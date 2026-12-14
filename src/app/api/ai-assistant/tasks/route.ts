import { providerRequest, launchAssignment, getAssignmentResult } from "@/app/lib/ai-assistant/execution";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";

export const dynamic = "force-dynamic";

async function authorize() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return null;

  const db = createAdminClient();

  const { data: role, error } = await db
    .from("user_roles")
    .select("role,status")
    .eq("user_id", user.id)
    .eq("role", "admin")
    .eq("status", "active")
    .limit(1)
    .maybeSingle();

  if (error || !role) return null;

  return { user, db };
}

function reply(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store" }
  });
}

export async function GET() {
  const auth = await authorize();

  if (!auth) {
    return reply({ error: "Unauthorized" }, 403);
  }

  const [tasks, settings] = await Promise.all([
    auth.db
      .from("ai_assistant_tasks")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100),

    auth.db
      .from("ai_assistant_settings")
      .select("*")
      .eq("id", 1)
      .single()
  ]);

  if (tasks.error || settings.error) {
    return reply({ error: "Unable to load tasks" }, 500);
  }

  return reply({
    tasks: tasks.data,
    settings: settings.data
  });
}

export async function POST(request: NextRequest) {
  const auth = await authorize();

  if (!auth) {
    return reply({ error: "Unauthorized" }, 403);
  }

  const origin = request.headers.get("origin");

  if (
    origin !== "https://www.royalsbloodline.com" &&
    origin !== "https://royalsbloodline.com"
  ) {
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


  if (body.action === "disable_launching") {
    const { error } = await auth.db
      .from("ai_assistant_settings")
      .update({
        task_launching_enabled: false,
        daily_automation_enabled: false,
        updated_at: now
      })
      .eq("id", 1);

    if (error) {
      return reply({
        error: "Unable to disable launching"
      }, 500);
    }

    return reply({
      success: true,
      launching_enabled: false
    });
  }

  if (body.action === "create") {
    const title = typeof body.title === "string"
      ? body.title.trim()
      : "";

    const instructions = typeof body.instructions === "string"
      ? body.instructions.trim()
      : "";

    const budget = Number(body.budget);

    if (
      !title ||
      title.length > 120 ||
      !instructions ||
      instructions.length > 8000 ||
      !Number.isFinite(budget) ||
      budget < 0.25 ||
      budget > 2
    ) {
      return reply({
        error: "Invalid title, instructions or budget"
      }, 400);
    }

    const { data, error } = await auth.db
      .from("ai_assistant_tasks")
      .insert({
        title,
        instructions,
        task_type: "custom",
        status: "draft",
        model: "bu-4.0",
        budget_usd: budget,
        created_by: auth.user.id
      })
      .select()
      .single();

    if (error) {
      return reply({ error: "Unable to save task" }, 500);
    }

    return reply({ success: true, task: data });
  }

  if (
    typeof body.id !== "string" ||
    !/^[0-9a-f-]{36}$/i.test(body.id)
  ) {
    return reply({ error: "Invalid task ID" }, 400);
  }


  const { data: targetTask, error: targetError } =
    await auth.db
      .from("ai_assistant_tasks")
      .select("task_type")
      .eq("id", body.id)
      .maybeSingle();

  if (targetError || !targetTask) {
    return reply({ error: "Assignment unavailable" }, 404);
  }

  if (targetTask.task_type === "backstage_sync") {
    return reply({
      error: "Backstage assignments are managed by the dedicated automation workflow."
    }, 409);
  }

  if (body.action === "launch") {
    const [taskResult, settingsResult] = await Promise.all([
      auth.db.from("ai_assistant_tasks")
        .select("*")
        .eq("id", body.id)
        .single(),
      auth.db.from("ai_assistant_settings")
        .select("*")
        .eq("id", 1)
        .single()
    ]);

    const task = taskResult.data;
    const settings = settingsResult.data;

    if (taskResult.error || settingsResult.error || !task || !settings) {
      return reply({ error: "Unable to verify assignment" }, 500);
    }

    if (!settings.task_launching_enabled) {
      return reply({ error: "Task launching is disabled" }, 403);
    }

    if (
      task.status !== "approved" ||
      !task.approved_by ||
      !task.approved_at
    ) {
      return reply({ error: "Administrator approval required" }, 409);
    }

    const budget = Number(task.budget_usd);
    const maximum = Number(settings.maximum_task_budget);
    const reserve = Number(settings.minimum_credit_balance);

    if (
      !Number.isFinite(budget) ||
      !Number.isFinite(maximum) ||
      !Number.isFinite(reserve) ||
      reserve < 0 ||
      budget < 0.25 ||
      budget > Math.min(maximum, 2)
    ) {
      return reply({ error: "Assignment exceeds spending limit" }, 400);
    }

    let account;

    try {
      account = await providerRequest("v3/billing/account");
    } catch {
      return reply({ error: "Unable to verify available credits" }, 503);
    }

    const balance = account.totalCreditsBalanceUsd;

    if (
      typeof balance !== "number" ||
      !Number.isFinite(balance) ||
      balance < reserve + budget
    ) {
      return reply({ error: "Insufficient available credits" }, 402);
    }

    if (account.activeSessionCount !== 0) {
      return reply({ error: "Another provider browser is active" }, 409);
    }

    const { data: claimed, error: claimError } = await auth.db
      .from("ai_assistant_tasks")
      .update({
        status: "launching",
        started_at: now,
        updated_at: now
      })
      .eq("id", task.id)
      .eq("status", "approved")
      .select()
      .maybeSingle();

    if (claimError || !claimed) {
      return reply({ error: "Another assignment may be active" }, 409);
    }

    const { data: latestSettings, error: latestError } = await auth.db
      .from("ai_assistant_settings")
      .select("task_launching_enabled")
      .eq("id", 1)
      .single();

    if (latestError || !latestSettings?.task_launching_enabled) {
      await auth.db.from("ai_assistant_tasks")
        .update({ status: "approved", updated_at: now })
        .eq("id", task.id)
        .eq("status", "launching");

      return reply({ error: "Task launching is disabled" }, 403);
    }

    try {
      const run = await launchAssignment(
        task.instructions,
        budget
      );

      if (
        typeof run.id !== "string" ||
        !/^[0-9a-f-]{36}$/i.test(run.id)
      ) {
        throw new Error("Provider run ID unavailable");
      }

      const { error } = await auth.db
        .from("ai_assistant_tasks")
        .update({
          status: "running",
          provider_run_id: run.id,
          provider_session_id: run.sessionId ?? null,
          updated_at: new Date().toISOString()
        })
        .eq("id", task.id)
        .eq("status", "launching");

      if (error) {
        return reply({
          error: "Provider accepted the run but local tracking failed. Check Browser Use before retrying."
        }, 500);
      }

      return reply({
        success: true,
        provider_run_id: run.id
      });
    } catch {
      await auth.db
        .from("ai_assistant_tasks")
        .update({
          error_message: "Launch outcome uncertain. Verify Browser Use before releasing this assignment.",
          updated_at: new Date().toISOString()
        })
        .eq("id", task.id)
        .eq("status", "launching");

      return reply({
        error: "Launch outcome uncertain. Do not retry until Browser Use has been checked."
      }, 502);
    }
  }

  if (body.action === "sync") {
    const { data: task, error } = await auth.db
      .from("ai_assistant_tasks")
      .select("*")
      .eq("id", body.id)
      .single();

    if (error || !task || !task.provider_run_id) {
      return reply({ error: "Provider execution unavailable" }, 404);
    }

    try {
      const run = await getAssignmentResult(task.provider_run_id);

      const statusMap: Record<string, string> = {
        queued: "running",
        dispatching: "running",
        running: "running",
        completed: "completed",
        failed: "failed",
        cancelled: "cancelled"
      };

      const status = statusMap[run.status];

      if (!status) {
        return reply({ error: "Unknown provider status" }, 502);
      }

      const terminal = [
        "completed", "failed", "cancelled"
      ].includes(status);

      const cost = run.totalCostUsd == null
        ? NaN
        : Number(run.totalCostUsd);

      const patch: Record<string, unknown> = {
        status,
        last_polled_at: now,
        updated_at: now
      };

      if (Number.isFinite(cost) && cost >= 0) {
        patch.actual_cost_usd = cost;
      }

      if (terminal) {
        patch.completed_at = task.completed_at ?? now;

        const result = typeof run.result === "string"
          ? run.result
          : typeof run.output === "string"
            ? run.output
            : null;

        if (result) {
          patch.result_summary = result.slice(0, 20000);
        }
      }

      const { error: updateError } = await auth.db
        .from("ai_assistant_tasks")
        .update(patch)
        .eq("id", task.id)
        .eq("status", task.status);

      if (updateError) {
        return reply({ error: "Unable to save execution status" }, 500);
      }

      return reply({ success: true, status });
    } catch {
      return reply({ error: "Unable to retrieve execution" }, 502);
    }
  }

  if (body.action === "approve") {
    const { data, error } = await auth.db
      .from("ai_assistant_tasks")
      .update({
        status: "approved",
        approved_by: auth.user.id,
        approved_at: now,
        updated_at: now
      })
      .eq("id", body.id)
      .eq("status", "draft")
      .select()
      .maybeSingle();

    if (error || !data) {
      return reply({ error: "Task cannot be approved" }, 409);
    }

    return reply({ success: true, task: data });
  }


  if (body.action === "cancel_running") {
    const { data: task, error } = await auth.db
      .from("ai_assistant_tasks")
      .select("*")
      .eq("id", body.id)
      .single();

    if (
      error || !task ||
      task.status !== "running" ||
      !task.provider_run_id ||
      !/^[0-9a-f-]{36}$/i.test(task.provider_run_id)
    ) {
      return reply({
        error: "No cancellable execution found"
      }, 409);
    }

    try {
      const run = await providerRequest(
        `v4/runs/${task.provider_run_id}/cancel`,
        "POST"
      );

      if (!["completed", "failed", "cancelled"].includes(run.status)) {
        return reply({
          error: "Cancellation not yet confirmed"
        }, 409);
      }

      const cost = Number(run.totalCostUsd);

      const patch: Record<string, unknown> = {
        status: run.status,
        completed_at: now,
        updated_at: now,
        last_polled_at: now
      };

      if (
        run.totalCostUsd != null &&
        Number.isFinite(cost) &&
        cost >= 0
      ) {
        patch.actual_cost_usd = cost;
      }

      const { data: saved, error: saveError } = await auth.db
        .from("ai_assistant_tasks")
        .update(patch)
        .eq("id", task.id)
        .eq("status", "running")
        .select("id")
        .maybeSingle();

      if (saveError || !saved) {
        return reply({
          error: "Provider stopped; refresh local status"
        }, 409);
      }

      return reply({
        success: true,
        status: run.status
      });

    } catch {
      return reply({
        error: "Cancellation not confirmed. Check Browser Use."
      }, 502);
    }
  }

  if (body.action === "cancel") {
    const { data, error } = await auth.db
      .from("ai_assistant_tasks")
      .update({
        status: "cancelled",
        completed_at: now,
        updated_at: now
      })
      .eq("id", body.id)
      .in("status", ["draft", "approved"])
      .select()
      .maybeSingle();

    if (error || !data) {
      return reply({ error: "Task cannot be cancelled" }, 409);
    }

    return reply({ success: true, task: data });
  }

  return reply({ error: "Unsupported action" }, 400);
}
