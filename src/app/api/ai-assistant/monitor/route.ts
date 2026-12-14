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
    .neq("task_type", "backstage_sync")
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

      const browserClosedAt = new Date().toISOString();



      if (run.status !== status) continue;

      const cost = Number(run.totalCostUsd);

      const patch: Record<string, unknown> = {
        status,
        completed_at: task.completed_at ?? now,
        last_polled_at: now,
        updated_at: now,
        browser_closed_at: browserClosedAt,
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
          `Assignment: ${String(task.title).replace(/[\r\n]/g, " ").slice(0, 120)}`,
          `Assignment ID: ${task.id}`,
          task.started_at
            ? `Duration: ${Math.max(0, Math.round(
                (new Date(task.completed_at ?? now).getTime() -
                 new Date(task.started_at).getTime()) / 1000
              ))} seconds`
            : "Duration unavailable",
          "Browser shutdown: Confirmed",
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

  const billingResults = [];

  if (results.length === 0) {
    const cutoff = new Date(Date.now() - 180000).toISOString();

    const { data: billingTasks } = await db
      .from("ai_assistant_tasks")
      .select("id, provider_session_id")
      .in("status", ["completed", "failed", "cancelled"])
      .eq("notification_status", "sent")
      .not("provider_session_id", "is", null)
      .lt("completed_at", cutoff)
      .is("cost_checked_at", null)
      .limit(1);

    for (const task of billingTasks ?? []) {
      try {
        const sessionId = task.provider_session_id;

        if (!/^[0-9a-f-]{36}$/i.test(sessionId)) continue;

        const cost = await providerRequest(
          `v4/sessions/${sessionId}/cost`
        );

        if (cost.sessionId !== sessionId || cost.numRuns !== 1) {
          throw new Error("Session billing ownership not confirmed");
        }

        const money = (value: unknown) => {
          if (
            typeof value !== "string" &&
            typeof value !== "number"
          ) {
            throw new Error("Missing billing value");
          }

          if (typeof value === "string" && !value.trim()) {
            throw new Error("Empty billing value");
          }

          const amount = Number(value);

          if (!Number.isFinite(amount) || amount < 0) {
            throw new Error("Invalid billing value");
          }

          return amount;
        };

        const { error: billingError } = await db
          .from("ai_assistant_tasks")
          .update({
            llm_cost_usd: money(cost.llmCostUsd),
            search_cost_usd: money(cost.searchCostUsd),
            browser_cost_usd: money(cost.browserCostUsd),
            proxy_cost_usd: money(cost.proxyCostUsd),
            total_cost_usd: money(cost.totalCostUsd),
            cost_checked_at: new Date().toISOString()
          })
          .eq("id", task.id)
          .is("cost_checked_at", null);

        if (billingError) throw billingError;

        billingResults.push({
          id: task.id,
          status: "cost_recorded"
        });

      } catch {
        billingResults.push({
          id: task.id,
          status: "billing_unavailable"
        });
      }
    }
  }

  return NextResponse.json({
    success: true,
    results,
    billingResults
  });
}
