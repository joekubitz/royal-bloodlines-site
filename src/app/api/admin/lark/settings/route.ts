import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";

export const dynamic = "force-dynamic";

const features = [
  "automated_announcements",
  "agent_performance_reports",
  "battle_scheduling",
  "creator_monitoring",
  "new_creator_alerts",
];

const availableFeatures = [
  "automated_announcements",
  "agent_performance_reports",
  "battle_scheduling",
  "creator_monitoring",
  "new_creator_alerts",
];

async function isAdmin() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return false;

  const { data: role, error } = await supabase
    .from("user_roles")
    .select("role, status")
    .eq("user_id", user.id)
    .maybeSingle();

  return (
    !error &&
    role?.role === "admin" &&
    role?.status === "active"
  );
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
      .select("feature_key, enabled, updated_at");

    if (error) throw error;

    return NextResponse.json({
      settings: data ?? [],
      availableFeatures,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not load automation settings." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    if (!(await isAdmin())) {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      );
    }

    const body = await request.json();

    const featureKey = String(
      body.feature_key || ""
    );

    const enabled = body.enabled;

    if (
      !features.includes(featureKey) ||
      typeof enabled !== "boolean"
    ) {
      return NextResponse.json(
        { error: "Invalid automation settings." },
        { status: 400 }
      );
    }

    const db = createAdminClient();

    if (enabled) {
      if (!availableFeatures.includes(featureKey)) {
        return NextResponse.json(
          { error: "This automation is not ready." },
          { status: 400 }
        );
      }

      if (
        featureKey === "agent_performance_reports" ||
        featureKey === "creator_monitoring" ||
        featureKey === "new_creator_alerts"
      ) {
        const [roles, access, links] = await Promise.all([
          db.from("user_roles")
            .select("user_id")
            .eq("role", "agent")
            .eq("status", "active"),

          db.from("analytics_agent_access")
            .select("user_id, backstage_manager")
            .eq("status", "active"),

          db.from("lark_user_links")
            .select("user_id")
            .eq("enabled", true),
        ]);

        for (const result of [roles, access, links]) {
          if (result.error) throw result.error;
        }

        const activeAgents = new Set(
          (roles.data ?? []).map(row => row.user_id)
        );

        const linkedAgents = new Set(
          (links.data ?? []).map(row => row.user_id)
        );

        const eligible = (access.data ?? []).filter(
          row =>
            row.backstage_manager &&
            activeAgents.has(row.user_id) &&
            linkedAgents.has(row.user_id)
        );

        if (!eligible.length) {
          return NextResponse.json(
            {
              error:
                "Link and enable at least one eligible agent before activating this automation.",
            },
            { status: 400 }
          );
        }
      }

      if (featureKey === "battle_scheduling") {
        const [agents, groups, announcements] =
          await Promise.all([
            db.from("lark_battle_recipient_directory")
              .select("creator_user_id")
              .not("agent_lark_open_id", "is", null)
              .limit(1),

            db.from("lark_battle_group_directory")
              .select("chat_id")
              .limit(1),

            db.from("lark_chat_links")
              .select("chat_id")
              .eq("enabled", true)
              .eq("purpose", "announcements")
              .is("agency_id", null)
              .limit(1),
          ]);

        for (const result of [
          agents, groups, announcements
        ]) {
          if (result.error) throw result.error;
        }

        if (
          !agents.data?.length &&
          !groups.data?.length &&
          !announcements.data?.length
        ) {
          return NextResponse.json(
            {
              error:
                "Connect at least one eligible battle agent, agency group, or network announcement group before activating Battle Scheduling.",
            },
            { status: 400 }
          );
        }
      }

      if (body.confirmed !== true) {
        return NextResponse.json(
          { error: "Activation confirmation required." },
          { status: 400 }
        );
      }

      if (
        !process.env.LARK_APP_ID ||
        !process.env.LARK_APP_SECRET
      ) {
        return NextResponse.json(
          { error: "Lark credentials are missing." },
          { status: 400 }
        );
      }

      const { count, error } = await db
        .from("lark_notification_queue")
        .select("id", { count: "exact", head: true })
        .eq("notification_type", "test")
        .eq("status", "sent")
        .not("lark_message_id", "is", null);

      if (error) throw error;

      if (!count) {
        return NextResponse.json(
          {
            error:
              "Complete a successful Lark test message before enabling automations.",
          },
          { status: 400 }
        );
      }
    }

    const { data, error } = await db
      .from("lark_integration_settings")
      .update({
        enabled,
        updated_at: new Date().toISOString(),
      })
      .eq("feature_key", featureKey)
      .select("feature_key, enabled, updated_at")
      .single();

    if (error) throw error;

    return NextResponse.json({
      success: true,
      setting: data,
    });

  } catch {
    return NextResponse.json(
      { error: "Could not update automation settings." },
      { status: 500 }
    );
  }
}
