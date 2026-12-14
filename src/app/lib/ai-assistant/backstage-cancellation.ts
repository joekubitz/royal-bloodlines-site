import "server-only";

import { createAdminClient } from "@/app/supabase/admin";
import { providerRequest } from "./execution";

export async function requestBackstageCancellation() {
  const db = createAdminClient();

  const { data: task, error } = await db
    .from("ai_assistant_tasks")
    .select("*")
    .eq("task_type", "backstage_sync")
    .in("status", ["launching", "running", "review_required"])
    .limit(1)
    .maybeSingle();

  if (error) throw error;

  if (!task) {
    return { status: "no_active_assignment" };
  }

  if (
    task.status !== "running" ||
    !task.provider_run_id ||
    !task.provider_session_id ||
    !task.provider_workspace_id
  ) {
    return {
      status: "reconciliation_required",
      taskId: task.id
    };
  }

  const run = await providerRequest(
    `v4/runs/${task.provider_run_id}`
  );

  if (
    run.id !== task.provider_run_id ||
    run.sessionId !== task.provider_session_id ||
    run.workspaceId !== task.provider_workspace_id
  ) {
    throw new Error("Provider ownership mismatch");
  }

  const { data: claimed, error: claimError } = await db
    .from("ai_assistant_tasks")
    .update({
      cancellation_requested_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    })
    .eq("id", task.id)
    .eq("status", "running")
    .select("id")
    .maybeSingle();

  if (claimError) throw claimError;

  if (!claimed) {
    return { status: "reconciliation_required" };
  }

  if (["completed", "failed", "cancelled"].includes(run.status)) {
    return { status: "awaiting_monitor" };
  }

  if (!["queued", "dispatching", "running"].includes(run.status)) {
    throw new Error("Unknown provider status");
  }

  try {
    await providerRequest(
      `v4/runs/${task.provider_run_id}/cancel`,
      "POST"
    );

    return {
      status: "cancellation_requested",
      taskId: task.id
    };
  } catch {
    return {
      status: "cancellation_uncertain",
      taskId: task.id
    };
  }
}
