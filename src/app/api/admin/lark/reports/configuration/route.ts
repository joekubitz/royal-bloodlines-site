import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";

export const dynamic = "force-dynamic";

const featureKey = "agent_performance_reports";

const booleanFields = [
  "include_goals",
  "include_battles",
  "include_diamonds",
  "include_compliance",
  "include_dashboard_link",
  "include_previous_month",
  "skip_unchanged_imports",
] as const;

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
      .select("enabled, configuration, updated_at")
      .eq("feature_key", featureKey)
      .single();

    if (error) throw error;

    return NextResponse.json({
      success: true,
      settings: data,
    });

  } catch (error) {
    console.error("REPORT CONFIGURATION ERROR:", error);

    return NextResponse.json(
      { error: "Could not load report configuration." },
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

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return NextResponse.json(
        { error: "Invalid configuration." },
        { status: 400 }
      );
    }

    const frequency = body.frequency;
    const deliveryDay = body.delivery_day;
    const deliveryTime = body.delivery_time;

    if (
      !["daily", "weekly", "monthly"].includes(frequency)
    ) {
      return NextResponse.json(
        { error: "Invalid report frequency." },
        { status: 400 }
      );
    }

    if (
      !Number.isInteger(deliveryDay) ||
      deliveryDay < 0 ||
      deliveryDay > 6
    ) {
      return NextResponse.json(
        { error: "Invalid delivery day." },
        { status: 400 }
      );
    }

    if (
      typeof deliveryTime !== "string" ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(deliveryTime)
    ) {
      return NextResponse.json(
        { error: "Invalid delivery time." },
        { status: 400 }
      );
    }

    const configuration: Record<
      string,
      string | number | boolean
    > = {
      frequency,
      delivery_day: deliveryDay,
      delivery_time: deliveryTime,
      timezone: "America/Chicago",
    };

    for (const field of booleanFields) {
      if (typeof body[field] !== "boolean") {
        return NextResponse.json(
          { error: `Invalid setting: ${field}` },
          { status: 400 }
        );
      }

      configuration[field] = body[field];
    }

    if (
      !body.include_diamonds &&
      !body.include_compliance &&
      !body.include_battles &&
      !body.include_goals &&
      !body.include_previous_month
    ) {
      return NextResponse.json(
        { error: "Select at least one report metric." },
        { status: 400 }
      );
    }

    const db = createAdminClient();

    const { data, error } = await db
      .from("lark_integration_settings")
      .update({
        configuration,
        updated_at: new Date().toISOString(),
      })
      .eq("feature_key", featureKey)
      .select("enabled, configuration, updated_at")
      .single();

    if (error) throw error;

    return NextResponse.json({
      success: true,
      settings: data,
    });

  } catch (error) {
    console.error("REPORT CONFIGURATION SAVE ERROR:", error);

    return NextResponse.json(
      { error: "Could not save report configuration." },
      { status: 500 }
    );
  }
}
