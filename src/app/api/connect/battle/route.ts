import { NextRequest, NextResponse } from "next/server";
import { createRequestClient } from "@/app/supabase/request";
import { createAdminClient } from "@/app/supabase/admin";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function respond(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
    },
  });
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
    if (
      process.env.VERCEL_ENV !== "preview" ||
      process.env.ROYALS_CONNECT_ENABLED !== "true"
    ) {
      return respond({
        success: false,
        error: "Royals Connect is not available yet.",
      }, 403);
    }

    const session = await createRequestClient(request);

    const {
      data: { user },
      error: authError,
    } = await session.auth.getUser();

    if (authError || !user) {
      return respond({
        success: false,
        error: "Unauthorized.",
      }, 401);
    }

    const testUsers = new Set(
      (process.env.ROYALS_CONNECT_TEST_USER_IDS ?? "")
        .split(",")
        .map(id => id.trim().toLowerCase())
        .filter(Boolean)
    );

    if (!testUsers.has(user.id.toLowerCase())) {
      return respond({
        success: false,
        error: "Royals Connect testing access required.",
      }, 403);
    }

    const body = await request.json().catch(() => null);

    const matchId = body?.matchId;

    if (
      typeof matchId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(matchId)
    ) {
      return respond({
        success: false,
        error: "Invalid battle.",
      }, 400);
    }

    const db = createAdminClient();

    const { data: match, error: matchError } = await db
      .from("crownlink_matches")
      .select("id,creator_one_id,creator_two_id,status")
      .eq("id", matchId)
      .eq("status", "approved")
      .maybeSingle();

    if (matchError) throw matchError;

    if (
      !match ||
      ![match.creator_one_id, match.creator_two_id].includes(user.id) ||
      !testUsers.has(match.creator_one_id.toLowerCase()) ||
      !testUsers.has(match.creator_two_id.toLowerCase())
    ) {
      return respond({
        success: false,
        error: "Battle conversation unavailable.",
      }, 403);
    }

    const { data, error } = await db.rpc(
      "royals_connect_open_battle_chat",
      {
        p_actor_id: user.id,
        p_match_id: matchId,
      }
    );

    if (error || !data) {
      return respond({
        success: false,
        error: "Unable to open battle conversation.",
      }, 403);
    }

    return respond({
      success: true,
      conversation_id: data,
    });

  } catch {
    return respond({
      success: false,
      error: "Unable to connect to Royals Connect.",
    }, 500);
  }
}
