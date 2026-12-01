import { NextResponse } from "next/server";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";
import { loadMonitoringAgents } from "@/app/lib/lark/monitoring-data";

export const dynamic = "force-dynamic";

const booleanKeys = [
  "agent_dms",
  "new_creator_notifications",
  "manager_transfer_notifications",
  "website_registration_status",
  "include_creator_statistics",
  "include_onboarding_reminder",
] as const;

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

  const [settings, registry, agents, pending] =
    await Promise.all([
      db.from("lark_integration_settings")
        .select("enabled, configuration")
        .eq("feature_key", "new_creator_alerts")
        .single(),

      db.from("lark_creator_registry")
        .select("creator_id", {
          count: "exact",
          head: true,
        }),

      loadMonitoringAgents(),

      db.from("lark_new_creator_events")
        .select("id", {
          count: "exact",
          head: true,
        })
        .in("status", ["pending", "processing"]),
    ]);

  for (const result of [settings, registry, pending]) {
    if (result.error) throw result.error;
  }

  return {
    enabled: settings.data?.enabled ?? false,
    configuration: settings.data?.configuration ?? {},
    registeredCreators: registry.count ?? 0,
    connectedAgents: new Set(
      agents.map(agent => agent.userId)
    ).size,
    pendingEvents: pending.count ?? 0,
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
    console.error("NEW CREATOR CONFIG GET:", error);

    return NextResponse.json(
      { error: "Unable to load creator alert settings." },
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

    const config: Record<string, boolean | string | number> = {
      timezone: "America/Chicago",
      leadership_notifications: false,
      returning_creator_notifications: false,
    };

    for (const key of booleanKeys) {
      if (typeof body?.[key] !== "boolean") {
        return NextResponse.json(
          { error: `Invalid setting: ${key}` },
          { status: 400 }
        );
      }

      config[key] = body[key];
    }

    for (const [key, min, max] of [
      ["maximum_joining_days", 1, 30],
      ["max_data_age_days", 1, 14],
    ] as const) {
      const value = body?.[key];

      if (
        typeof value !== "number" ||
        !Number.isInteger(value) ||
        value < min ||
        value > max
      ) {
        return NextResponse.json(
          { error: `Invalid setting: ${key}` },
          { status: 400 }
        );
      }

      config[key] = value;
    }

    const db = createAdminClient();

    const { error } = await db
      .from("lark_integration_settings")
      .update({
        configuration: config,
        updated_at: new Date().toISOString(),
      })
      .eq("feature_key", "new_creator_alerts");

    if (error) throw error;

    return NextResponse.json(
      await loadConfiguration()
    );

  } catch (error) {
    console.error("NEW CREATOR CONFIG UPDATE:", error);

    return NextResponse.json(
      { error: "Unable to save creator alert settings." },
      { status: 500 }
    );
  }
}
