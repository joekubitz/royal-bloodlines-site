import { NextResponse } from "next/server";
import { getFlyerAccess } from "@/app/lib/flyers/auth";
import { generateMatchFlyer } from "@/app/lib/flyers/generate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  try {
    const access = await getFlyerAccess(request);

    if (!access) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const { db, user, role } = access;
    const matchId = new URL(request.url)
      .searchParams.get("matchId");

    let creatorIds: string[] = [];

    if (role.role === "creator") {
      creatorIds = [user.id];
    } else if (role.role === "agent") {
      const { data, error } = await db
        .from("crownlink_profiles")
        .select("user_id")
        .eq("agent_user_id", user.id);

      if (error) throw error;

      creatorIds = (data || []).map(p => p.user_id);
    } else if (role.role !== "admin") {
      return NextResponse.json(
        { error: "Access denied." },
        { status: 403 }
      );
    }

    if (role.role !== "admin" && !creatorIds.length) {
      return NextResponse.json({ matches: [] });
    }

    let query = db
      .from("crownlink_matches")
      .select("id,event_id,creator_one_id,creator_two_id,status")
      .eq("status", "approved");

    if (role.role !== "admin") {
      const ids = creatorIds.join(",");

      query = query.or(
        `creator_one_id.in.(${ids}),creator_two_id.in.(${ids})`
      );
    }

    if (matchId) {
      query = query.eq("id", matchId);
    }

    const { data, error } = await query;

    if (error) throw error;

    const matches = data || [];

    if (matchId) {
      if (!matches.length) {
        return NextResponse.json(
          { error: "Battle not available." },
          { status: 404 }
        );
      }

      const result = await generateMatchFlyer(matchId);

      return new Response(new Uint8Array(result.png), {
        headers: {
          "Content-Type": "image/png",
          "Content-Disposition":
            `inline; filename="${result.filename}"`,
          "Cache-Control": "private, no-store"
        }
      });
    }

    if (!matches.length) {
      return NextResponse.json({ matches: [] });
    }

    const eventIds = [...new Set(
      matches.map(m => m.event_id)
    )];

    const userIds = [...new Set(
      matches.flatMap(m => [
        m.creator_one_id,
        m.creator_two_id
      ])
    )];

    const [events, profiles, settings] = await Promise.all([
      db.from("crownlink_events")
        .select("id,name")
        .in("id", eventIds),

      db.from("crownlink_profiles")
        .select("user_id,tiktok_username")
        .in("user_id", userIds),

      db.from("crownlink_flyer_event_settings")
        .select("event_id,template_id")
        .in("event_id", eventIds)
    ]);

    for (const result of [events, profiles, settings]) {
      if (result.error) throw result.error;
    }

    const templateIds = [...new Set(
      (settings.data || []).map(s => s.template_id)
    )].filter(Boolean);

    const publishedIds = new Set<string>();

    if (templateIds.length) {
      const { data, error } = await db
        .from("crownlink_flyer_templates")
        .select("id")
        .eq("status", "published")
        .in("id", templateIds);

      if (error) throw error;

      for (const template of data || []) {
        publishedIds.add(template.id);
      }
    }

    const availableEvents = new Set(
      (settings.data || [])
        .filter(s => publishedIds.has(s.template_id))
        .map(s => s.event_id)
    );

    const photos = await db
      .from("crownlink_flyer_photos")
      .select("user_id,storage_path")
      .in("user_id", userIds);

    if (photos.error) throw photos.error;

    const photoUsers = new Set(
      (photos.data || [])
        .filter(p => Boolean(p.storage_path))
        .map(p => p.user_id)
    );

    const eventMap = new Map(
      (events.data || []).map(e => [e.id, e.name])
    );

    const profileMap = new Map(
      (profiles.data || []).map(p => [
        p.user_id,
        p.tiktok_username
      ])
    );

    return NextResponse.json({
      matches: matches
        .filter(m => availableEvents.has(m.event_id))
        .map(m => ({
          id: m.id,
          event: eventMap.get(m.event_id) || "Battle",
          creatorOne: profileMap.get(m.creator_one_id) || "",
          creatorTwo: profileMap.get(m.creator_two_id) || "",
          ready: Boolean(
            photoUsers.has(m.creator_one_id) &&
            photoUsers.has(m.creator_two_id) &&
            profileMap.get(m.creator_one_id) &&
            profileMap.get(m.creator_two_id)
          )
        }))
    }, {
      headers: { "Cache-Control": "private, no-store" }
    });

  } catch (error) {
    console.error("BATTLE FLYERS:", error);

    return NextResponse.json({
      error: "Flyer unavailable. Both creators need battle pictures and a valid battle schedule."
    }, { status: 500 });
  }
}
