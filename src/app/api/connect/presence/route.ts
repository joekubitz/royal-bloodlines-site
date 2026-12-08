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

  return { db, user };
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

    if (conversationId !== null) {

      if (!isUUID(conversationId)) {
        return failure({ code: "22023" });
      }

      const { data, error } = await auth.db.rpc(
        "royals_connect_preview_presence",
        {
          p_actor_id: auth.user.id,
          p_conversation_id: conversationId,
        }
      );

      if (error) return failure(error);

      const allowed = new Set(
        (process.env.ROYALS_CONNECT_TEST_USER_IDS ?? "")
          .split(",")
          .map(id => id.trim().toLowerCase())
          .filter(Boolean)
      );

      const members = Array.isArray(data)
        ? data.filter(member =>
            isUUID(member.user_id) &&
            allowed.has(member.user_id.toLowerCase())
          )
        : [];

      return respond({ success: true, members });
    }

    const { data, error } = await auth.db.rpc(
      "royals_connect_preview_privacy",
      {
        p_actor_id: auth.user.id,
        p_show_online: null,
        p_share_receipts: null,
      }
    );

    if (error) return failure(error);

    return respond({
      success: true,
      privacy: data,
    });

  } catch {
    return failure(null);
  }
}

export async function POST(request: NextRequest) {
  try {

    const auth = await authenticate(request);

    if (
      !auth ||
      process.env.ROYALS_CONNECT_WRITES_ENABLED !== "true"
    ) {
      return failure({ code: "42501" });
    }

    const body = await request.json().catch(() => null);

    if (body?.action === "heartbeat") {

      const { error } = await auth.db.rpc(
        "royals_connect_preview_heartbeat",
        { p_actor_id: auth.user.id }
      );

      if (error) return failure(error);

      return respond({ success: true });
    }

    if (body?.action === "privacy") {

      if (
        typeof body.showOnlineStatus !== "boolean" ||
        typeof body.shareReadReceipts !== "boolean"
      ) {
        return failure({ code: "22023" });
      }

      const { data, error } = await auth.db.rpc(
        "royals_connect_preview_privacy",
        {
          p_actor_id: auth.user.id,
          p_show_online: body.showOnlineStatus,
          p_share_receipts: body.shareReadReceipts,
        }
      );

      if (error) return failure(error);

      return respond({
        success: true,
        privacy: data,
      });
    }

    return failure({ code: "22023" });

  } catch {
    return failure(null);
  }
}
