import "server-only";

import { createAdminClient } from "@/app/supabase/admin";

import {
  verifyBackstageExecutionReadiness,
  launchBackstageExport
} from "./backstage-execution";

import {
  createBackstageWorkspace
} from "./backstage-workspace";

export async function processScheduledBackstageLaunch() {
  const db = createAdminClient();

  const { data: allowed, error: allowedError } =
    await db.rpc("ai_backstage_auto_publish_allowed");

  if (allowedError) {
    throw new Error("Unable to verify publishing authorization");
  }

  if (allowed !== true) {
    return { status: "disabled" };
  }

  const config = await verifyBackstageExecutionReadiness();

  const cutoff = new Date(
    Date.now() - 30 * 60 * 1000
  ).toISOString();

  const { data: task, error: taskError } = await db
    .from("ai_assistant_tasks")
    .select("id")
    .eq("task_type", "backstage_sync")
    .eq("schedule_id", config.scheduleId)
    .eq("status", "approved")
    .gte("scheduled_for", cutoff)
    .lte("scheduled_for", new Date().toISOString())
    .order("scheduled_for", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (taskError) {
    throw new Error("Unable to retrieve scheduled assignment");
  }

  if (!task) {
    return { status: "no_due_assignment" };
  }

  const { data: claimed, error: claimError } = await db.rpc(
    "ai_backstage_claim_task",
    { p_task_id: task.id }
  );

  if (claimError) {
    throw new Error("Unable to claim Backstage assignment");
  }

  if (claimed !== true) {
    return { status: "not_claimed" };
  }

  let workspaceId: string | null = null;

  try {
    workspaceId = await createBackstageWorkspace(task.id);

    const { data: savedWorkspace, error: workspaceError } =
      await db
        .from("ai_assistant_tasks")
        .update({
          provider_workspace_id: workspaceId,
          workspace_created_at: new Date().toISOString(),
          backstage_stage: "workspace_created",
          updated_at: new Date().toISOString()
        })
        .eq("id", task.id)
        .eq("status", "launching")
        .select("id")
        .maybeSingle();

    if (workspaceError || !savedWorkspace) {
      throw new Error("Unable to save workspace ownership");
    }

    const run = await launchBackstageExport(
      task.id,
      workspaceId
    );

    const { data: savedRun, error: runError } = await db
      .from("ai_assistant_tasks")
      .update({
        status: "running",
        provider_run_id: run.runId,
        provider_session_id: run.sessionId,
        backstage_stage: "export_running",
        processing_error: null,
        updated_at: new Date().toISOString()
      })
      .eq("id", task.id)
      .eq("status", "launching")
      .select("id")
      .maybeSingle();

    if (runError || !savedRun) {
      throw new Error("Unable to save provider execution");
    }

    return {
      status: "running",
      taskId: task.id,
      runId: run.runId
    };

  } catch {
    const { error: trackingError } = await db
      .from("ai_assistant_tasks")
      .update({
        backstage_stage: "launch_uncertain",
        backstage_outcome: "launch_uncertain",
        notification_status: null,
        processing_error:
          "Launch interrupted. Provider reconciliation required before retrying.",
        updated_at: new Date().toISOString()
      })
      .eq("id", task.id)
      .eq("status", "launching");

    return {
      status: "launch_uncertain",
      taskId: task.id,
      workspaceId,
      trackingUpdated: !trackingError
    };
  }
}
