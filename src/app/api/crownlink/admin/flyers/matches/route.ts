import { NextResponse } from "next/server";
import { getFlyerAccess } from "@/app/lib/flyers/auth";
import { loadFlyerMatch } from "@/app/lib/flyers/match-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const access = await getFlyerAccess(request);

    if (!access || access.role.role !== "admin") {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      );
    }

    const url = new URL(request.url);
    const eventId = url.searchParams.get("eventId");
    const matchId = url.searchParams.get("matchId");

    const headers = {
      "Cache-Control": "private, no-store"
    };

    if (matchId) {
      const match = await loadFlyerMatch(matchId);

      return NextResponse.json({
        success: true,
        match
      }, { headers });
    }

    if (!eventId) {
      const { data, error } = await access.db
        .from("crownlink_events")
        .select("id,name,event_date,status")
        .order("event_date", { ascending: false });

      if (error) throw error;

      return NextResponse.json({
        success: true,
        events: data ?? []
      }, { headers });
    }

    const { data, error } = await access.db
      .from("crownlink_matches")
      .select("id,creator_one_id,creator_two_id,event_date_id,schedule_slot_id")
      .eq("event_id", eventId)
      .eq("status", "approved")
      .order("id");

    if (error) throw error;

    const matches = data ?? [];

    const ids = [...new Set(matches.flatMap(match => [
      match.creator_one_id,
      match.creator_two_id
    ]))];

    const profiles = new Map<string, string>();
    const photos = new Set<string>();

    for (let i = 0; i < ids.length; i += 100) {
      const batch = ids.slice(i, i + 100);

      const [p, f] = await Promise.all([
        access.db.from("crownlink_profiles")
          .select("user_id,tiktok_username")
          .in("user_id", batch),

        access.db.from("crownlink_flyer_photos")
          .select("user_id")
          .in("user_id", batch)
      ]);

      if (p.error || f.error) {
        throw new Error("Unable to load creator readiness.");
      }

      for (const row of p.data ?? []) {
        profiles.set(row.user_id, row.tiktok_username || "");
      }

      for (const row of f.data ?? []) {
        photos.add(row.user_id);
      }
    }

    function creator(id: string) {
      return {
        userId: id,
        username: profiles.get(id) || "",
        hasPicture: photos.has(id)
      };
    }

    const result = matches.map(match => {
      const one = creator(match.creator_one_id);
      const two = creator(match.creator_two_id);

      return {
        ...match,
        one,
        two,
        ready: Boolean(
          one.username &&
          two.username &&
          one.hasPicture &&
          two.hasPicture &&
          match.event_date_id &&
          match.schedule_slot_id
        )
      };
    });

    return NextResponse.json({
      success: true,
      matches: result,
      summary: {
        total: result.length,
        ready: result.filter(match => match.ready).length,
        needsAttention: result.filter(match => !match.ready).length
      }
    }, { headers });

  } catch (error) {
    console.error("FLYER MATCH DATA ERROR:", error);

    return NextResponse.json({
      error: "Unable to load battle flyer information."
    }, { status: 500 });
  }
}
