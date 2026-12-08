import { NextRequest, NextResponse } from "next/server";
import { createRequestClient } from "@/app/supabase/request";
import { createAdminClient } from "@/app/supabase/admin";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function respond(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

function isUUID(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

async function authenticate(request: NextRequest) {
  if (!request.headers.get("authorization")
      ?.match(/^Bearer\s+\S+$/i)) return null;

  if (
    process.env.VERCEL_ENV !== "preview" ||
    process.env.ROYALS_CONNECT_ENABLED !== "true"
  ) return null;

  const session = await createRequestClient(request);
  const { data: { user }, error } = await session.auth.getUser();

  if (error || !user) return null;

  const allowed = new Set(
    (process.env.ROYALS_CONNECT_TEST_USER_IDS ?? "")
      .split(",")
      .map(id => id.trim().toLowerCase())
      .filter(Boolean)
  );

  if (!allowed.has(user.id.toLowerCase())) return null;

  const db = createAdminClient();

  const { data: role, error: roleError } = await db
    .from("user_roles")
    .select("role,status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (roleError) throw roleError;

  if (
    role?.status !== "active" ||
    !["admin", "agent", "creator"].includes(role.role)
  ) return null;


  const { data: tester, error: testerError } =
    await db.rpc("royals_connect_is_tester", {
      p_user_id: user.id,
    });

  if (testerError || tester !== true) return null;

  return { db, user, allowed };
}

function failure(error: { code?: string } | null) {
  const status =
    error?.code === "42501" ? 403 :
    error?.code === "22023" ? 400 :
    error?.code === "23505" ? 409 :
    error?.code === "P4290" ? 429 : 500;

  return respond({
    success: false,
    error: status === 403
      ? "Conversation unavailable."
      : status === 400
        ? "Invalid messaging request."
        : status === 409
          ? "Message conflict. Refresh and try again."
          : status === 429
            ? "Too many messages. Please wait a moment."
            : "Unable to complete messaging request.",
  }, status);
}

export async function GET(request: NextRequest) {
  try {
    const auth = await authenticate(request);

    if (!auth) return failure({ code: "42501" });

    const conversationId =
      request.nextUrl.searchParams.get("conversationId");

    if (conversationId === null) {
      const { data, error } = await auth.db.rpc(
        "royals_connect_preview_inbox",
        { p_actor_id: auth.user.id }
      );

      if (error) return failure(error);

      const conversations = Array.isArray(data)
        ? data.map(item => ({
            ...item,
            is_opponent_online:
              item.kind === "direct" &&
              isUUID(item.opponent_id) &&
              auth.allowed.has(item.opponent_id.toLowerCase())
                ? item.is_opponent_online ?? null
                : null,
          }))
        : [];

      return respond({
        success: true,
        conversations,
        current_user_id: auth.user.id,
        writes_enabled:
          process.env.ROYALS_CONNECT_WRITES_ENABLED === "true",
        writable_conversation_ids:
          Array.isArray(data)
            ? data.filter(item => item.can_send === true)
                .map(item => item.id)
            : [],
      });
    }

    const beforeId =
      request.nextUrl.searchParams.get("beforeId");

    if (
      !isUUID(conversationId) ||
      (beforeId !== null && !isUUID(beforeId))
    ) return failure({ code: "22023" });

    const { data, error } = await auth.db.rpc(
      "royals_connect_preview_history_v3",
      {
        p_actor_id: auth.user.id,
        p_conversation_id: conversationId,
        p_before_id: beforeId,
        p_limit: 50,
      }
    );

    if (error) return failure(error);

    const { data: typingUsers, error: typingError } =
      await auth.db.rpc(
        "royals_connect_preview_typing_users",
        {
          p_actor_id: auth.user.id,
          p_conversation_id: conversationId,
        }
      );

    if (typingError) return failure(typingError);

    return respond({
      success: true,
      messages: Array.isArray(data)
        ? data.map(message => ({
            ...message,
            read_by: Array.isArray(message.read_by)
              ? message.read_by.filter(
                  (reader: { user_id?: unknown }) =>
                    isUUID(reader.user_id) &&
                    auth.allowed.has(reader.user_id.toLowerCase())
                )
              : [],
          }))
        : [],
      typing_users: Array.isArray(typingUsers)
        ? typingUsers.filter(member =>
            isUUID(member.id) &&
            auth.allowed.has(member.id.toLowerCase())
          )
        : [],
    });

  } catch {
    return failure(null);
  }
}

export async function POST(request: NextRequest) {
  // Connect preview write safeguard
  if (!request.headers.get("authorization")
      ?.match(/^Bearer\s+\S+$/i)) {
    return NextResponse.json({
      success: false,
      error: "Unauthorized.",
    }, { status: 401 });
  }

  if (process.env.ROYALS_CONNECT_WRITES_ENABLED !== "true") {
    return NextResponse.json({
      success: false,
      error: "Messaging is disabled.",
    }, { status: 403 });
  }

  try {
    const auth = await authenticate(request);

    if (!auth) return failure({ code: "42501" });

    if (
      process.env.ROYALS_CONNECT_WRITES_ENABLED !== "true"
    ) return failure({ code: "42501" });

    const body = await request.json().catch(() => null);

    if (!isUUID(body?.conversationId)) {
      return failure({ code: "22023" });
    }

    const { data: access, error: accessError } =
      await auth.db.rpc("royals_connect_preview_access", {
        p_actor_id: auth.user.id,
        p_conversation_id: body.conversationId,
        p_writing: body.action === "send",
      });

    if (accessError || access !== true) {
      return failure({ code: "42501" });
    }

    if (body.action === "typing") {
      if (typeof body.typing !== "boolean") {
        return failure({ code: "22023" });
      }

      const { error } = await auth.db.rpc(
        "royals_connect_preview_typing",
        {
          p_actor_id: auth.user.id,
          p_conversation_id: body.conversationId,
          p_typing: body.typing,
        }
      );

      if (error) return failure(error);

      return respond({ success: true });
    }

    if (body.action === "read") {
      if (!isUUID(body.messageId)) {
        return failure({ code: "22023" });
      }

      const { error } = await auth.db.rpc(
        "royals_connect_preview_read",
        {
          p_actor_id: auth.user.id,
          p_conversation_id: body.conversationId,
          p_message_id: body.messageId,
        }
      );

      if (error) return failure(error);

      return respond({ success: true });
    }

    if (
      body.action !== "send" ||
      !isUUID(body.clientMessageId) ||
      typeof body.message !== "string" ||
      !body.message.trim() ||
      body.message.length > 10000 ||
      (
        body.replyToId != null &&
        !isUUID(body.replyToId)
      )
    ) return failure({ code: "22023" });

    const { data, error } = await auth.db.rpc(
      "royals_connect_preview_send",
      {
        p_actor_id: auth.user.id,
        p_conversation_id: body.conversationId,
        p_client_message_id: body.clientMessageId,
        p_body: body.message,
        p_reply_to_id: body.replyToId ?? null,
      }
    );

    if (error) return failure(error);

    return respond({
      success: true,
      message: data,
    });

  } catch {
    return failure(null);
  }
}
