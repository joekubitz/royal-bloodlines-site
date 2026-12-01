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
