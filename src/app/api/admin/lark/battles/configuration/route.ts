import { NextResponse } from "next/server";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";

export const dynamic = "force-dynamic";

const booleanKeys = [
  "agent_dms",
  "agency_groups",
  "opponent_assignments",
  "schedule_changes",
  "battle_cancellations",
  "new_event_announcements",
  "published_schedule_announcements",
  "daily_battle_summary",
  "pre_battle_reminders",
] as const;

const unavailableKeys: readonly string[] = [];

async function isAdmin() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return false;

  const { data, error } = await supabase
    .from("user_roles")
    .select("user_id")
    .eq("user_id", user.id)
    .eq("role", "admin")
    .eq("status", "active")
    .limit(1);

  return !error && Boolean(data?.length);
}

export async function GET() {
  try {
    if (!(await isAdmin())) {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      );
    }

    const db = createAdminClient();

    const { data, error } = await db
      .from("lark_integration_settings")
      .select("enabled, configuration")
      .eq("feature_key", "battle_scheduling")
      .single();

    if (error) throw error;

    return NextResponse.json({
      success: true,
      enabled: data.enabled,
      configuration: data.configuration,
      unavailable: unavailableKeys,
    });

  } catch (error) {
    console.error("LARK BATTLE CONFIG GET:", error);

    return NextResponse.json(
      { error: "Unable to load battle settings." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    if (!(await isAdmin())) {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      );
    }

    const body = await request.json();

    const config: Record<string, boolean | string | number> = {};

    for (const key of booleanKeys) {
      if (typeof body?.[key] !== "boolean") {
        return NextResponse.json(
          { error: `Invalid setting: ${key}` },
          { status: 400 }
        );
      }

      config[key] = body[key];
    }

    for (const key of unavailableKeys) {
      if (config[key] === true) {
        return NextResponse.json(
          { error: `${key} is not available yet.` },
          { status: 400 }
        );
      }
    }

    if (
      typeof body.daily_summary_time !== "string" ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(
        body.daily_summary_time
      )
    ) {
      return NextResponse.json(
        { error: "Invalid daily summary time." },
        { status: 400 }
      );
    }

    if (![15, 30, 60, 120].includes(body.reminder_minutes)) {
      return NextResponse.json(
        { error: "Invalid reminder interval." },
        { status: 400 }
      );
    }

    config.daily_summary_time = body.daily_summary_time;
    config.reminder_minutes = body.reminder_minutes;
    config.timezone = "America/Chicago";

    const db = createAdminClient();

    const { data, error } = await db
      .from("lark_integration_settings")
      .update({
        configuration: config,
        updated_at: new Date().toISOString(),
      })
      .eq("feature_key", "battle_scheduling")
      .select("enabled, configuration")
      .single();

    if (error) throw error;

    return NextResponse.json({
      success: true,
      enabled: data.enabled,
      configuration: data.configuration,
      unavailable: unavailableKeys,
    });

  } catch (error) {
    console.error("LARK BATTLE CONFIG UPDATE:", error);

    return NextResponse.json(
      { error: "Unable to save battle settings." },
      { status: 500 }
    );
  }
}
