import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";

export const dynamic = "force-dynamic";

async function authorize() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return null;

  const db = createAdminClient();

  const { data, error } = await db
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .eq("role", "admin")
    .eq("status", "active")
    .limit(1)
    .maybeSingle();

  return error || !data ? null : { user, db };
}

function reply(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store" }
  });
}

export async function GET() {
  const auth = await authorize();
  if (!auth) return reply({ error: "Unauthorized" }, 403);

  const [schedules, settings] = await Promise.all([
    auth.db.from("ai_assistant_schedules")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100),
    auth.db.from("ai_assistant_settings")
      .select("daily_automation_enabled")
      .eq("id", 1)
      .single()
  ]);

  if (schedules.error || settings.error) {
    return reply({ error: "Unable to load schedules" }, 500);
  }

  return reply({
    schedules: schedules.data,
    schedulerEnabled: settings.data.daily_automation_enabled
  });
}

export async function POST(request: NextRequest) {
  const auth = await authorize();
  if (!auth) return reply({ error: "Unauthorized" }, 403);

  const origin = request.headers.get("origin");

  if (![
    "https://www.royalsbloodline.com",
    "https://royalsbloodline.com"
  ].includes(origin ?? "")) {
    return reply({ error: "Invalid origin" }, 403);
  }

  let body;

  try {
    const raw = await request.text();
    if (raw.length > 16000) {
      return reply({ error: "Request too large" }, 413);
    }

    body = JSON.parse(raw);

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return reply({ error: "Invalid request" }, 400);
    }
  } catch {
    return reply({ error: "Invalid request" }, 400);
  }

  const now = new Date().toISOString();

  if (body.action === "create") {
    const title = typeof body.title === "string"
      ? body.title.trim() : "";

    const instructions = typeof body.instructions === "string"
      ? body.instructions.trim() : "";

    const budget = Number(body.budget);
    const frequency = body.frequency;
    const time = body.time;
    const weekday = frequency === "weekly"
      ? Number(body.weekday) : null;

    if (
      !title || title.length > 120 ||
      !instructions || instructions.length > 8000 ||
      !Number.isFinite(budget) ||
      budget < 0.25 || budget > 2 ||
      !["daily", "weekly"].includes(frequency) ||
      typeof time !== "string" ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ||
      (frequency === "weekly" &&
        (!Number.isInteger(weekday) ||
          weekday === null || weekday < 0 || weekday > 6))
    ) {
      return reply({ error: "Invalid schedule configuration" }, 400);
    }

    const { data, error } = await auth.db
      .from("ai_assistant_schedules")
      .insert({
        title,
        instructions,
        budget_usd: budget,
        frequency,
        scheduled_time: time,
        weekday,
        timezone: "America/Chicago",
        task_type: "custom",
        model: "bu-4.0",
        enabled: false,
        require_approval: true,
        created_by: auth.user.id
      })
      .select()
      .single();

    if (error) {
      return reply({ error: "Unable to create schedule" }, 500);
    }

    return reply({ success: true, schedule: data });
  }

  if (
    typeof body.id !== "string" ||
    !/^[0-9a-f-]{36}$/i.test(body.id)
  ) {
    return reply({ error: "Invalid schedule ID" }, 400);
  }

  if (body.action === "pause") {
    const { error } = await auth.db
      .from("ai_assistant_schedules")
      .update({
        enabled: false,
        next_run_at: null,
        updated_at: now
      })
      .eq("id", body.id);

    return error
      ? reply({ error: "Unable to pause schedule" }, 500)
      : reply({ success: true });
  }

  if (body.action === "enable") {
    const { data: schedule, error } = await auth.db
      .from("ai_assistant_schedules")
      .select("*")
      .eq("id", body.id)
      .single();

    if (error || !schedule ||
        !schedule.require_approval ||
        schedule.task_type !== "custom") {
      return reply({ error: "Schedule unavailable" }, 409);
    }

    const next = await auth.db.rpc(
      "ai_assistant_next_occurrence",
      {
        p_frequency: schedule.frequency,
        p_time: schedule.scheduled_time,
        p_timezone: schedule.timezone,
        p_weekday: schedule.weekday,
        p_after: now
      }
    );

    if (next.error || !next.data) {
      return reply({ error: "Unable to calculate schedule" }, 500);
    }

    const { error: updateError } = await auth.db
      .from("ai_assistant_schedules")
      .update({
        enabled: true,
        require_approval: true,
        next_run_at: next.data,
        last_error: null,
        updated_at: now
      })
      .eq("id", body.id);

    return updateError
      ? reply({ error: "Unable to enable schedule" }, 500)
      : reply({ success: true });
  }

  return reply({ error: "Unsupported action" }, 400);
}
