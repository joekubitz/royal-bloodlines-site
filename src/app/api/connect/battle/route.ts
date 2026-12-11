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

export async function POST(request: NextRequest) {
  try {
    if (
      process.env.VERCEL_ENV !== "preview" ||
      process.env.ROYALS_CONNECT_ENABLED !== "true" ||
      process.env.ROYALS_CONNECT_WRITES_ENABLED !== "true"
    ) {
      return respond({
        success: false,
        error: "Battle messaging is unavailable.",
      }, 403);
    }

    const token = request.headers.get("authorization")
      ?.match(/^Bearer\s+(\S+)$/i)?.[1];

    if (!token) {
      return respond({
        success: false,
        error: "Unauthorized.",
      }, 401);
    }

    const db = createAdminClient();

    const { data: { user }, error: authError } =
      await db.auth.getUser(token);

    if (authError || !user) {
      return respond({
        success: false,
        error: "Unauthorized.",
      }, 401);
    }

    const allowed = (
      process.env.ROYALS_CONNECT_TEST_USER_IDS ?? ""
    )
      .split(",")
      .map(id => id.trim().toLowerCase())
      .filter(isUUID);

    if (!allowed.includes(user.id.toLowerCase())) {
      return respond({
        success: false,
        error: "Testing access required.",
      }, 403);
    }

    const body = await request.json().catch(() => null);

    if (!isUUID(body?.matchId)) {
      return respond({
        success: false,
        error: "Invalid battle.",
      }, 400);
    }

    const { data, error } = await db.rpc(
      "royals_connect_preview_open_battle",
      {
        p_actor_id: user.id,
        p_match_id: body.matchId,
        p_allowed_users: allowed,
      }
    );

    if (error || !data) {
      return respond({
        success: false,
        error: "Battle conversation unavailable.",
      }, error?.code === "42501" ? 403 : 500);
    }

    return respond({
      success: true,
      conversation_id: data,
    });

  } catch {
    return respond({
      success: false,
      error: "Unable to open battle conversation.",
    }, 500);
  }
}
