import { NextRequest, NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/app/supabase/admin";
import { providerRequest, stopAssignmentBrowsers } from "@/app/lib/ai-assistant/execution";
import { sendAssistantNotification } from "@/app/lib/ai-assistant/lark";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(request: NextRequest) {
  const secret = process.env.AI_ASSISTANT_API_SECRET;
  if (!secret) return false;

  const hash = (value: string) =>
    createHash("sha256").update(value).digest();

  return timingSafeEqual(
    hash(request.headers.get("authorization") ?? ""),
    hash(`Bearer ${secret}`)
  );
}

export async function POST(request: NextRequest) {
  if (!authorized(request)) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  const db = createAdminClient();

  const { data: tasks, error } = await db
    .from("ai_assistant_tasks")
    .select("*")
    .in("status", ["running", "completed", "failed", "cancelled"])
    .not("provider_run_id", "is", null)
    .is("notification_status", null)
    .order("updated_at", { ascending: true })
    .limit(2);

  if (error) {
    return NextResponse.json(
      { error: "Unable to load tracked executions" },
      { status: 500 }
    );
  }

  const results = [];

  for (const task of tasks ?? []) {
    try {
      const runId = task.provider_run_id;

      if (!/^[0-9a-f-]{36}$/i.test(runId)) continue;

      const statusResult = await providerRequest(
        `v4/runs/${runId}/status`
      );

      const status = statusResult.status;
      const now = new Date().toISOString();

      if (["queued", "dispatching", "running"].includes(status)) {
        await db.from("ai_assistant_tasks")
          .update({ last_polled_at: now, updated_at: now })
          .eq("id", task.id)
          .eq("status", "running");

        results.push({ id: task.id, status });
        continue;
      }

      if (!["completed", "failed", "cancelled"].includes(status)) {
        continue;
      }

      const run = await providerRequest(`v4/runs/${runId}`);

      if (run.status !== status) continue;

      if (
        !task.provider_session_id ||
        run.sessionId !== task.provider_session_id
      ) {
        throw new Error("Assignment session ownership not confirmed");
      }

      await stopAssignmentBrowsers(task.provider_session_id);


      if (run.status !== status) continue;

      const cost = Number(run.totalCostUsd);

      const patch: Record<string, unknown> = {
        status,
        completed_at: task.completed_at ?? now,
        last_polled_at: now,
        updated_at: now,
        notification_status: "sending"
      };

      if (
        run.totalCostUsd != null &&
        Number.isFinite(cost) &&
        cost >= 0
      ) {
        patch.actual_cost_usd = cost;
      }


      const result = typeof run.result === "string"
        ? run.result
        : typeof run.output === "string"
          ? run.output
          : null;

      if (result) {
        patch.result_summary = result.slice(0, 20000);
      }

      const { data: claimed, error: claimError } = await db
        .from("ai_assistant_tasks")
        .update(patch)
        .eq("id", task.id)
        .is("notification_status", null)
        .select("id")
        .maybeSingle();

      if (claimError || !claimed) continue;

      let delivery = "sent";

      try {
        await sendAssistantNotification([
          "ROYALS AI ASSISTANT",
          "",
          "Assignment execution update",
          `Assignment ID: ${task.id}`,
          `Provider status: ${status.toUpperCase()}`,
          run.totalCostUsd != null && Number.isFinite(cost)
            ? `Reported run cost: $${cost.toFixed(4)}`
            : "Run cost unavailable",
          "",
          "Provider completion does not independently verify task results.",
          "https://www.royalsbloodline.com/portal/ai-assistant"
        ].join("\n"));
      } catch {
        delivery = "uncertain";
      }

      await db.from("ai_assistant_tasks")
        .update({
          notification_status: delivery,
          updated_at: new Date().toISOString()
        })
        .eq("id", task.id)
        .eq("notification_status", "sending");

      results.push({ id: task.id, status, delivery });

    } catch {
      results.push({
        id: task.id,
        status: "monitoring_error"
      });
    }
  }

  return NextResponse.json({
    success: true,
    results
  });
}
