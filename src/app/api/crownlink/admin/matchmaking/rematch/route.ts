import { after } from "next/server";
import { automaticallyGenerateFlyers } from "@/app/lib/flyers/automatic";
import { battlePreviewGuard } from "../../_lib/battle-preview";
import { NextResponse } from "next/server";
import { createRequestClient } from "@/app/supabase/request";
import { createAdminClient } from "@/app/supabase/admin";
import { sendMatchApprovedDiscordNotifications } from "@/app/lib/crownlink/sendMatchApprovedDiscordNotifications";

const pairKey = (a: string, b: string) =>
  [a, b].sort().join("|");

export async function POST(request: Request) {
  try {
    const supabase = await createRequestClient(request);
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Not authenticated." },
        { status: 401 }
      );
    }

    const { data: roles, error: roleError } = await supabase
      .from("user_roles")
      .select("role, status")
      .eq("user_id", user.id);

    if (roleError) throw roleError;

    if (!roles?.some(r =>
      r.role === "admin" && r.status === "active"
    )) {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const matchId = String(body.matchId || "").trim();

    if (!matchId) {
      return NextResponse.json(
        { error: "Match ID required." },
        { status: 400 }
      );
    }

    const db = createAdminClient();

    const { data: target, error: targetError } = await db
      .from("crownlink_matches")
      .select("*")
      .eq("id", matchId)
      .single();

    if (targetError || !target) {
      return NextResponse.json(
        { error: "Match not found." },
        { status: 404 }
      );
    }

    const blockedRequest = battlePreviewGuard(user.id, target.event_id);
    if (blockedRequest) return blockedRequest;

    if (
      !["approved", "suggested"].includes(target.status) ||
      !target.event_date_id ||
      !target.schedule_slot_id
    ) {
      return NextResponse.json(
        { error: "This battle cannot be rematched." },
        { status: 400 }
      );
    }

    const [matchesResult, slotsResult, blockedResult] =
      await Promise.all([
        db.from("crownlink_matches")
          .select("*")
          .eq("event_id", target.event_id)
          .in("status", ["approved", "suggested"]),
        db.from("crownlink_schedule_slots")
          .select("*")
          .eq("event_date_id", target.event_date_id),
        db.from("crownlink_event_unavailable_times")
          .select("*")
          .eq("event_id", target.event_id)
          .eq("event_date_id", target.event_date_id)
      ]);

    for (const result of [
      matchesResult, slotsResult, blockedResult
    ]) {
      if (result.error) throw result.error;
    }

    const matches = matchesResult.data ?? [];
    const matchIds = matches.map(m => m.id);
    const creatorIds = [...new Set(matches.flatMap(m => [
      m.creator_one_id, m.creator_two_id
    ]))];

    const [profilesResult, attendanceResult, resultsResult] =
      await Promise.all([
        db.from("crownlink_profiles")
          .select("user_id, diamond_level")
          .in("user_id", creatorIds),
        db.from("crownlink_match_attendance")
          .select("match_id")
          .in("match_id", matchIds),
        db.from("crownlink_match_results")
          .select("match_id")
          .in("match_id", matchIds)
      ]);

    for (const result of [
      profilesResult, attendanceResult, resultsResult
    ]) {
      if (result.error) throw result.error;
    }

    const protectedIds = new Set([
      ...(attendanceResult.data ?? []).map(r => r.match_id),
      ...(resultsResult.data ?? []).map(r => r.match_id)
    ]);

    const isProtected = (m: typeof target) =>
      protectedIds.has(m.id) ||
      m.creator_one_score != null ||
      m.creator_two_score != null;

    if (isProtected(target)) {
      return NextResponse.json(
        { error: "This battle already has attendance or results." },
        { status: 409 }
      );
    }

    const diamonds = new Map<string, number>(
      (profilesResult.data ?? []).map(p => [
        p.user_id, Number(p.diamond_level ?? 0)
      ])
    );

    const slots = new Map<string, string>(
      (slotsResult.data ?? []).map(s => [
        s.id, String(s.slot_time).slice(0, 8)
      ])
    );

    const blocked = new Set(
      (blockedResult.data ?? []).map(r =>
        `${r.user_id}|${String(r.blocked_time).slice(0, 8)}`
      )
    );

    const available = (id: string, slotId: string) => {
      const time = slots.get(slotId);
      return !!time && !blocked.has(`${id}|${time}`);
    };

    const gap = (a: string, b: string) =>
      Math.abs(
        (diamonds.get(a) ?? 0) -
        (diamonds.get(b) ?? 0)
      );

    const options: {
      otherMatchId: string;
      swapCreatorId: string;
      otherCreatorId: string;
      repeats: number;
      gap: number;
    }[] = [];

    for (const other of matches) {
      if (
        other.id === target.id ||
        other.event_date_id !== target.event_date_id ||
        !other.schedule_slot_id ||
        isProtected(other)
      ) continue;

      const a = [
        target.creator_one_id,
        target.creator_two_id
      ];

      const b = [
        other.creator_one_id,
        other.creator_two_id
      ];

      if (new Set([...a, ...b]).size !== 4) continue;

      const history = new Set(
        matches
          .filter(m => m.id !== target.id && m.id !== other.id)
          .map(m => pairKey(
            m.creator_one_id, m.creator_two_id
          ))
      );

      for (const movingA of a) {
        for (const movingB of b) {
          const stayingA = a.find(id => id !== movingA)!;
          const stayingB = b.find(id => id !== movingB)!;

          if (
            !available(movingB, target.schedule_slot_id) ||
            !available(stayingA, target.schedule_slot_id) ||
            !available(movingA, other.schedule_slot_id) ||
            !available(stayingB, other.schedule_slot_id)
          ) continue;

          const repeats =
            Number(history.has(pairKey(stayingA, movingB))) +
            Number(history.has(pairKey(stayingB, movingA)));

          const oldRepeats =
            Number(history.has(pairKey(a[0], a[1]))) +
            Number(history.has(pairKey(b[0], b[1])));

          if (repeats > oldRepeats) continue;

          options.push({
            otherMatchId: other.id,
            swapCreatorId: movingA,
            otherCreatorId: movingB,
            repeats,
            gap:
              gap(stayingA, movingB) +
              gap(stayingB, movingA)
          });
        }
      }
    }

    options.sort((a, b) =>
      a.repeats - b.repeats || a.gap - b.gap
    );

    const best = options[0];

    if (!best) {
      return NextResponse.json({
        error: "No compatible alternative opponents were found. Your original schedule has not been changed."
      }, { status: 409 });
    }

    const { error: swapError } = await db.rpc(
      "crownlink_swap_opponents",
      {
        p_match_id: target.id,
        p_other_match_id: best.otherMatchId,
        p_swap_creator_id: best.swapCreatorId,
        p_other_creator_id: best.otherCreatorId
      }
    );

    if (swapError) {
      return NextResponse.json(
        { error: swapError.message },
        { status: 409 }
      );
    }

    // Refresh flyers for both affected battles.
    after(async () => {
      await automaticallyGenerateFlyers([
        target.id,
        best.otherMatchId
      ]);
    });

    const changeRevision = crypto.randomUUID();

    const notifications = await Promise.allSettled(
      process.env.VERCEL_ENV === "production" ? [
      sendMatchApprovedDiscordNotifications(
        target.id, "battle_changed", changeRevision
      ),
      sendMatchApprovedDiscordNotifications(
        best.otherMatchId, "battle_changed", changeRevision
      )
    ] : []);

    return NextResponse.json({
      success: true,
      message: "Opponents successfully swapped.",
      notifications
    });

  } catch (error) {
    console.error("REMATCH ERROR:", error);

    return NextResponse.json(
      { error: "Unable to rematch this battle." },
      { status: 500 }
    );
  }
}
