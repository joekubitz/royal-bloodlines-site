import { NextRequest, NextResponse } from "next/server";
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
  if (
    process.env.VERCEL_ENV !== "preview" ||
    process.env.ROYALS_CONNECT_ENABLED !== "true"
  ) return null;

  const token = request.headers.get("authorization")
    ?.match(/^Bearer\s+(\S+)$/i)?.[1];

  if (!token) return null;

  const db = createAdminClient();

  const { data: { user }, error } =
    await db.auth.getUser(token);

  if (error || !user) return null;

  const allowed = new Set(
    (process.env.ROYALS_CONNECT_TEST_USER_IDS ?? "")
      .split(",")
      .map(id => id.trim().toLowerCase())
      .filter(isUUID)
  );

  if (!allowed.has(user.id.toLowerCase())) return null;

  const { data: tester, error: testerError } =
    await db.rpc("royals_connect_is_tester", {
      p_user_id: user.id,
    });

  if (testerError || tester !== true) return null;

  return { db, user, allowed };
}

function failure(code?: string) {
  const status =
    code === "42501" ? 403 :
    code === "22023" ? 400 :
    code === "23505" ? 409 : 500;

  return respond({
    success: false,
    error:
      status === 403 ? "Access denied." :
      status === 400 ? "Invalid request." :
      status === 409 ? "Conversation conflict." :
      "Unable to complete request.",
  }, status);
}

export async function GET(request: NextRequest) {
  try {
    const auth = await authenticate(request);

    if (!auth) return failure("42501");


    const operation =
      request.nextUrl.searchParams.get("operation") ?? "directory";

    const conversationId =
      request.nextUrl.searchParams.get("conversationId");

    if (operation === "members") {
      if (!isUUID(conversationId)) return failure("22023");

      const { data, error } = await auth.db.rpc(
        "royals_connect_group_members",
        {
          p_actor_id: auth.user.id,
          p_conversation_id: conversationId,
        }
      );

      if (error) return failure(error.code);

      return respond({
        success: true,
        members: data ?? [],
      });
    }

    if (operation === "search" || operation === "pinned") {
      const query =
        request.nextUrl.searchParams.get("search") ?? "";

      if (!isUUID(conversationId) || query.length > 200) {
        return failure("22023");
      }

      const { data, error } = await auth.db.rpc(
        "royals_connect_search_messages",
        {
          p_actor_id: auth.user.id,
          p_conversation_id: conversationId,
          p_search: query.trim(),
          p_pinned_only: operation === "pinned",
        }
      );

      if (error) return failure(error.code);

      return respond({
        success: true,
        messages: data ?? [],
      });
    }

    if (operation === "reports") {
      const status =
        request.nextUrl.searchParams.get("status") ?? "pending";

      if (!["pending", "reviewed", "dismissed", "resolved"]
          .includes(status)) {
        return failure("22023");
      }

      const { data, error } = await auth.db.rpc(
        "royals_connect_report_queue",
        {
          p_actor_id: auth.user.id,
          p_status: status,
        }
      );

      if (error) return failure(error.code);

      return respond({
        success: true,
        reports: data ?? [],
      });
    }

    if (operation !== "directory") {
      return failure("22023");
    }

    const search =
      request.nextUrl.searchParams.get("search") ?? "";

    if (search.length > 100) return failure("22023");

    const { data, error } = await auth.db.rpc(
      "royals_connect_directory",
      {
        p_actor_id: auth.user.id,
        p_search: search.trim(),
      }
    );

    if (error) return failure(error.code);

    const members = Array.isArray(data)
      ? data.filter(member =>
          isUUID(member.id) &&
          auth.allowed.has(member.id.toLowerCase())
        )
      : [];

    return respond({ success: true, members });

  } catch {
    return failure();
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await authenticate(request);

    if (!auth ||
        process.env.ROYALS_CONNECT_WRITES_ENABLED !== "true") {
      return failure("42501");
    }

    const body = await request.json().catch(() => null);

    if (!body || typeof body.action !== "string") {
      return failure("22023");
    }

    const actor = auth.user.id;

    if (["invite", "remove", "transfer", "leave"]
        .includes(body.action)) {

      if (!isUUID(body.conversationId)) {
        return failure("22023");
      }

      if (
        body.action !== "leave" &&
        (
          !isUUID(body.targetId) ||
          !auth.allowed.has(body.targetId.toLowerCase())
        )
      ) {
        return failure("22023");
      }

      const { error } = await auth.db.rpc(
        "royals_connect_preview_group_action",
        {
          p_actor_id: actor,
          p_conversation_id: body.conversationId,
          p_action: body.action,
          p_target_id:
            body.action === "leave" ? null : body.targetId,
        }
      );

      if (error) return failure(error.code);

      return respond({ success: true });
    }

    if (["pin", "unpin"].includes(body.action)) {

      if (!isUUID(body.messageId)) {
        return failure("22023");
      }

      const { error } = await auth.db.rpc(
        "royals_connect_preview_pin",
        {
          p_actor_id: actor,
          p_message_id: body.messageId,
          p_pinned: body.action === "pin",
        }
      );

      if (error) return failure(error.code);

      return respond({ success: true });
    }

    if (body.action === "moderate") {

      if (
        !isUUID(body.reportId) ||
        !["review", "dismiss", "resolve", "remove_message"]
          .includes(body.moderationAction) ||
        (
          body.notes != null &&
          (
            typeof body.notes !== "string" ||
            body.notes.length > 2000
          )
        )
      ) {
        return failure("22023");
      }

      const { error } = await auth.db.rpc(
        "royals_connect_preview_review_report",
        {
          p_actor_id: actor,
          p_report_id: body.reportId,
          p_action: body.moderationAction,
          p_notes: body.notes ?? null,
        }
      );

      if (error) return failure(error.code);

      return respond({ success: true });
    }



    if (body.action === "create") {
      if (
        !["direct", "group"].includes(body.kind) ||
        !Array.isArray(body.memberIds) ||
        body.memberIds.length > 49 ||
        !body.memberIds.every((id: unknown) =>
          isUUID(id) && auth.allowed.has(id.toLowerCase())
        ) ||
        (body.name != null &&
          (typeof body.name !== "string" ||
           body.name.length > 100))
      ) return failure("22023");

      const { data, error } = await auth.db.rpc(
        "royals_connect_preview_create_chat",
        {
          p_actor_id: actor,
          p_kind: body.kind,
          p_member_ids: body.memberIds,
          p_name: body.name ?? null,
        }
      );

      if (error) return failure(error.code);

      return respond({
        success: true,
        conversation_id: data,
      });
    }

    if (["mute", "unmute", "rename"].includes(body.action)) {
      if (
        !isUUID(body.conversationId) ||
        (body.value != null &&
          (typeof body.value !== "string" ||
           body.value.length > 100))
      ) return failure("22023");


      const { data: access, error: accessError } =
        await auth.db.rpc("royals_connect_preview_access", {
          p_actor_id: actor,
          p_conversation_id: body.conversationId,
          p_writing: false,
        });

      if (accessError || access !== true) {
        return failure("42501");
      }

      const { error } = await auth.db.rpc(
        "royals_connect_preview_settings",
        {
          p_actor_id: actor,
          p_conversation_id: body.conversationId,
          p_action: body.action,
          p_value: body.value ?? null,
        }
      );

      if (error) return failure(error.code);

      return respond({ success: true });
    }

    if (
      ["edit", "delete", "react", "unreact", "report"]
        .includes(body.action)
    ) {
      if (
        !isUUID(body.messageId) ||
        (body.value != null &&
          (typeof body.value !== "string" ||
           body.value.length > 10000))
      ) return failure("22023");


      const { data: message, error: messageError } =
        await auth.db
          .from("royals_connect_messages")
          .select("conversation_id")
          .eq("id", body.messageId)
          .is("deleted_at", null)
          .maybeSingle();

      if (messageError || !message) {
        return failure("42501");
      }

      const { data: access, error: accessError } =
        await auth.db.rpc("royals_connect_preview_access", {
          p_actor_id: actor,
          p_conversation_id: message.conversation_id,
          p_writing: ["edit", "react"].includes(body.action),
        });

      if (accessError || access !== true) {
        return failure("42501");
      }

      const { error } = await auth.db.rpc(
        "royals_connect_preview_message_action",
        {
          p_actor_id: actor,
          p_message_id: body.messageId,
          p_action: body.action,
          p_value: body.value ?? null,
        }
      );

      if (error) return failure(error.code);

      return respond({ success: true });
    }

    if (["block", "unblock"].includes(body.action)) {
      if (
        !isUUID(body.targetId) ||
        !auth.allowed.has(body.targetId.toLowerCase())
      ) return failure("22023");

      const { error } = await auth.db.rpc(
        "royals_connect_preview_block",
        {
          p_actor_id: actor,
          p_target_id: body.targetId,
          p_block: body.action === "block",
        }
      );

      if (error) return failure(error.code);

      return respond({ success: true });
    }

    return failure("22023");

  } catch {
    return failure();
  }
}
