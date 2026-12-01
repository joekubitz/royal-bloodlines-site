import { NextResponse } from "next/server";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";
import { loadMonitoringAgents } from "@/app/lib/lark/monitoring-data";

export const dynamic = "force-dynamic";

const booleanKeys = [
  "agent_dms",
  "low_activity_alerts",
  "close_to_completion_alerts",
  "requirements_completed_alerts",
  "end_of_month_warnings",
  "skip_unchanged_imports",
] as const;

const numericLimits = {
  required_live_days: [1, 31],
  required_live_hours: [1, 744],
  close_live_days: [1, 31],
  close_live_hours: [1, 744],
  new_creator_grace_days: [0, 30],
  alert_cooldown_hours: [24, 168],
  max_data_age_days: [1, 7],
  minimum_reporting_days: [1, 28],
  end_of_month_warning_days: [1, 14],
} as const;

async function isAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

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

async function loadConfiguration() {
  const db = createAdminClient();

  const [settings, roles, access, agents] =
    await Promise.all([
      db.from("lark_integration_settings")
        .select("enabled, configuration")
        .eq("feature_key", "creator_monitoring")
        .single(),

      db.from("user_roles")
        .select("user_id")
        .eq("role", "agent")
        .eq("status", "active"),

      db.from("analytics_agent_access")
        .select("user_id, backstage_manager")
        .eq("status", "active"),

      loadMonitoringAgents(),
    ]);

  for (const result of [settings, roles, access]) {
    if (result.error) throw result.error;
  }

  const active = new Set(
    (roles.data ?? []).map(row => row.user_id)
  );

  const eligible = new Set(
    (access.data ?? [])
      .filter(row =>
        active.has(row.user_id) &&
        row.backstage_manager?.trim()
      )
      .map(row => row.user_id)
  );

  return {
    enabled: settings.data?.enabled ?? false,
    configuration: settings.data?.configuration ?? {},
    eligibleAgents: eligible.size,
    connectedAgents: new Set(
      agents.map(agent => agent.userId)
    ).size,
  };
}

export async function GET() {
  try {
    if (!(await isAdmin())) {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      );
    }

    return NextResponse.json(
      await loadConfiguration()
    );
  } catch (error) {
    console.error("MONITORING CONFIG GET:", error);

    return NextResponse.json(
      { error: "Unable to load monitoring settings." },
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

    const config: Record<string, boolean | number | string> = {
      timezone: "America/Chicago",
      inactivity_alerts: false,
      critical_inactivity_alerts: false,
      performance_decline_alerts: false,
      inactivity_days: 3,
      critical_inactivity_days: 7,
      performance_decline_percent: 30,
    };

    function invalid(key: string) {
      return NextResponse.json(
        { error: `Invalid setting: ${key}` },
        { status: 400 }
      );
    }

    for (const key of booleanKeys) {
      if (typeof body?.[key] !== "boolean") {
        return invalid(key);
      }
      config[key] = body[key];
    }

    for (const [key, limits] of Object.entries(numericLimits)) {
      const value = body?.[key];

      if (
        typeof value !== "number" ||
        !Number.isInteger(value) ||
        value < limits[0] ||
        value > limits[1]
      ) {
        return invalid(key);
      }

      config[key] = value;
    }

    if (
      body.close_live_days > body.required_live_days ||
      body.close_live_hours > body.required_live_hours ||
      (
        body.close_live_days === body.required_live_days &&
        body.close_live_hours === body.required_live_hours
      )
    ) {
      return invalid("close-to-completion thresholds");
    }

    if (
      typeof body.delivery_time !== "string" ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(body.delivery_time)
    ) {
      return invalid("delivery_time");
    }

    config.delivery_time = body.delivery_time;

    const db = createAdminClient();

    const { error } = await db
      .from("lark_integration_settings")
      .update({
        configuration: config,
        updated_at: new Date().toISOString(),
      })
      .eq("feature_key", "creator_monitoring");

    if (error) throw error;

    return NextResponse.json(
      await loadConfiguration()
    );
  } catch (error) {
    console.error("MONITORING CONFIG UPDATE:", error);

    return NextResponse.json(
      { error: "Unable to save monitoring settings." },
      { status: 500 }
    );
  }
}
