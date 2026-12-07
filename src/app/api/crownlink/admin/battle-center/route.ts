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

export async function GET(request: NextRequest) {
  try {
    const authorization = request.headers.get("authorization");

    if (!authorization?.toLowerCase().startsWith("bearer ")) {
      return respond({ success: false, error: "Unauthorized" }, 401);
    }

    const db = createAdminClient();
    const token = authorization.slice(7).trim();

    const { data: { user }, error: authError } =
      await db.auth.getUser(token);

    if (authError || !user) {
      return respond({ success: false, error: "Unauthorized" }, 401);
    }

    const { data: role, error: roleError } = await db
      .from("user_roles")
      .select("role, status")
      .eq("user_id", user.id)
      .maybeSingle();

    if (roleError) throw roleError;

    if (role?.role !== "admin" || role?.status !== "active") {
      return respond({
        success: false,
        error: "Administrator access required."
      }, 403);
    }

    async function loadRows(table: string, fields: string, order: string) {
      const rows: any[] = [];
      const pageSize = 500;

      for (let from = 0; ; from += pageSize) {
        const { data, error } = await db
          .from(table)
          .select(fields)
          .order(order)
          .range(from, from + pageSize - 1);

        if (error) throw error;

        rows.push(...(data ?? []));

        if ((data?.length ?? 0) < pageSize) break;
      }

      return rows;
    }

    const [events, dates, signups, matches, profiles, slots] =
      await Promise.all([
        loadRows(
          "crownlink_events",
          "id,name,description,prize_information,event_date,event_time,battle_interval_minutes,status",
          "id"
        ),
        loadRows(
          "crownlink_event_dates",
          "id,event_id,event_date",
          "id"
        ),
        loadRows(
          "crownlink_event_signups",
          "id,event_id,user_id,status",
          "id"
        ),
        loadRows(
          "crownlink_matches",
          "id,event_id,creator_one_id,creator_two_id,status,approved_at,event_date_id,schedule_slot_id",
          "id"
        ),
        loadRows(
          "crownlink_profiles",
          "user_id,display_name,tiktok_username,agency_name,diamond_level",
          "user_id"
        ),
        loadRows(
          "crownlink_schedule_slots",
          "id,event_id,event_date_id,slot_time",
          "id"
        ),
      ]);

    const profileMap = new Map(
      profiles.map(profile => [profile.user_id, profile])
    );

    const slotMap = new Map(
      slots.map(slot => [slot.id, slot])
    );

    const dateMap = new Map(
      dates.map(date => [date.id, date])
    );

    const eventResponse = events.map(event => {
      const eventSignups = signups.filter(
        signup => signup.event_id === event.id
      );

      const eventMatches = matches.filter(
        match => match.event_id === event.id
      );

      const eventDates = dates.filter(
        date => date.event_id === event.id
      );

      return {
        ...event,

        summary: {
          signups: eventSignups.filter(
            signup => signup.status === "signed_up"
          ).length,
          total_matches: eventMatches.length,
          approved_matches: eventMatches.filter(
            match => match.status === "approved"
          ).length,
          event_dates: eventDates.length,
        },

        dates: eventDates.sort(
          (a, b) => a.event_date.localeCompare(b.event_date)
        ),

        signups: eventSignups.map(signup => ({
          ...signup,
          creator: profileMap.get(signup.user_id) ?? null,
        })),

        matches: eventMatches.map(match => ({
          ...match,
          creator_one: profileMap.get(match.creator_one_id) ?? null,
          creator_two: profileMap.get(match.creator_two_id) ?? null,
          event_date: dateMap.get(match.event_date_id)?.event_date ?? null,
          slot_time: slotMap.get(match.schedule_slot_id)?.slot_time ?? null,
        })),
      };
    });

    return respond({
      success: true,
      totals: {
        total_events: events.length,
        active_events: events.filter(
          event => event.status === "active"
        ).length,
        total_signups: signups.filter(
          signup => signup.status === "signed_up"
        ).length,
        total_matches: matches.length,
        approved_matches: matches.filter(
          match => match.status === "approved"
        ).length,
      },
      events: eventResponse.sort(
        (a, b) => (b.event_date ?? "").localeCompare(a.event_date ?? "")
      ),
    });

  } catch (error) {
    console.error("Battle Center API error:", error);

    return respond({
      success: false,
      error: "Unable to load Battle Command Center."
    }, 500);
  }
}
