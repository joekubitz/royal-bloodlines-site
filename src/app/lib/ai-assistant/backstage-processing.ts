import "server-only";

import { createAdminClient } from "@/app/supabase/admin";

import {
  providerRequest,
  stopAssignmentBrowsers
} from "./execution";

import {
  downloadBackstageWorkspaceReport
} from "./backstage-workspace";

import {
  stageBackstageReport
} from "./backstage-staging";

import {
  publishStagedBackstageReport
} from "./backstage-publish";

export async function processBackstageExport(taskId: string) {
  const db = createAdminClient();

  const { data: task, error } = await db
    .from("ai_assistant_tasks")
    .select("*")
    .eq("id", taskId)
    .single();

  if (
    error ||
    !task ||
    task.task_type !== "backstage_sync" ||
    task.status !== "running" ||
    !task.provider_run_id ||
    !task.provider_session_id ||
    !task.provider_workspace_id
  ) {
    return { status: "not_eligible" };
  }

  const run = await providerRequest(
    `v4/runs/${task.provider_run_id}`
  );

  if (
    run.id !== task.provider_run_id ||
    run.sessionId !== task.provider_session_id ||
    run.workspaceId !== task.provider_workspace_id
  ) {
    throw new Error("Provider execution ownership mismatch");
  }

  if (
    ["queued", "dispatching", "running"].includes(run.status)
  ) {
    return { status: "running" };
  }

  if (
    !["completed", "failed", "cancelled"].includes(run.status)
  ) {
    throw new Error("Unknown provider execution status");
  }

  const now = new Date().toISOString();

  const { data: claimed, error: claimError } = await db
    .from("ai_assistant_tasks")
    .update({
      status: "review_required",
      backstage_stage: "processing",
      processing_started_at: now,
      last_polled_at: now,
      updated_at: now
    })
    .eq("id", taskId)
    .eq("status", "running")
    .select("id")
    .maybeSingle();

  if (claimError) throw claimError;

  if (!claimed) {
    return { status: "already_claimed" };
  }

  async function updateTask(
    values: Record<string, unknown>
  ) {
    const { error } = await db
      .from("ai_assistant_tasks")
      .update({
        ...values,
        updated_at: new Date().toISOString()
      })
      .eq("id", taskId);

    if (error) throw error;
  }

  async function finish(
    status: string,
    outcome: string,
    summary: string,
    extra: Record<string, unknown> = {}
  ) {
    await updateTask({
      ...extra,
      status,
      backstage_stage: "outcome_recorded",
      backstage_outcome: outcome,
      publishing_outcome: outcome,
      publishing_completed_at: new Date().toISOString(),
      completed_at: new Date().toISOString(),
      result_summary: summary,
      notification_status: null
    });

    return { status: outcome, taskId };
  }

  try {
    await stopAssignmentBrowsers(task.provider_session_id);

    const cost = Number(run.totalCostUsd);

    await updateTask({
      browser_closed_at: new Date().toISOString(),
      ...(run.totalCostUsd != null &&
        Number.isFinite(cost) &&
        cost >= 0
        ? { actual_cost_usd: cost }
        : {})
    });

    if (run.status !== "completed") {
      return await finish(
        run.status,
        "export_failed",
        "The Backstage export did not complete. No analytics were imported."
      );
    }

    const { data: allowed, error: authError } =
      await db.rpc("ai_backstage_auto_publish_allowed");

    if (authError || allowed !== true) {
      return await finish(
        "review_required",
        "authorization_required",
        "Automatic publishing is disabled or authorization is unavailable."
      );
    }

    await updateTask({
      backstage_stage: "downloading_report"
    });

    const file = await downloadBackstageWorkspaceReport(
      task.provider_workspace_id
    );

    await updateTask({
      report_downloaded_at: new Date().toISOString(),
      backstage_stage: "validating_report"
    });

    const staged = await stageBackstageReport(
      taskId,
      file.buffer,
      file.filename
    );

    await updateTask({
      report_validated_at: new Date().toISOString()
    });

    if (staged.status === "duplicate") {
      return await finish(
        "completed",
        "skipped_duplicate",
        [
          "No changes detected.",
          `Reporting period: ${staged.dataPeriod}`,
          `Creators: ${staged.creatorCount}`,
          `Diamonds: ${staged.totalDiamonds}`,
          "The existing analytics import was preserved."
        ].join("\n")
      );
    }

    if (!staged.reviewId) {
      throw new Error("Staged review identifier unavailable");
    }

    await updateTask({
      backstage_review_id: staged.reviewId,
      backstage_stage: "publishing"
    });

    const published = await publishStagedBackstageReport(
      staged.reviewId
    );

    if (
      published.status === "imported" ||
      published.status === "already_imported"
    ) {
      const { data: verified, error: verifyError } = await db
        .from("backstage_imports")
        .select(`
          id,
          ai_task_id,
          data_period,
          creator_count,
          verified_at,
          verified_creator_count,
          verified_diamonds,
          is_monthly_snapshot,
          import_source
        `)
        .eq("ai_task_id", taskId)
        .single();

      if (
        verifyError ||
        !verified ||
        verified.id !== published.importId ||
        !verified.verified_at ||
        verified.creator_count !==
          verified.verified_creator_count ||
        verified.verified_diamonds == null ||
        verified.is_monthly_snapshot !== false ||
        verified.import_source !== "ai_assistant"
      ) {
        throw new Error("Import verification unavailable");
      }

      const { data: review, error: reviewError } = await db
        .from("ai_backstage_import_reviews")
        .select("status,challenge_refresh,eligible_records,total_diamonds")
        .eq("id", staged.reviewId)
        .single();

      if (
        reviewError ||
        !review ||
        review.status !== "imported" ||
        review.eligible_records !== verified.creator_count ||
        String(review.total_diamonds) !==
          String(verified.verified_diamonds)
      ) {
        throw new Error("Import review verification failed");
      }

      const refresh = review.challenge_refresh;

      const challengeMessage = !refresh
        ? "Challenge refresh: Unconfirmed"
        : refresh.failed > 0
          ? "Challenge refresh: Attention required"
          : refresh.skipped
            ? "Challenge refresh: No applicable challenges"
            : `Challenges refreshed: ${refresh.refreshed}`;

      return await finish(
        "completed",
        "imported_verified",
        [
          "Analytics successfully imported and verified.",
          `Reporting period: ${verified.data_period}`,
          `Creators: ${verified.verified_creator_count}`,
          `Diamonds: ${verified.verified_diamonds}`,
          challengeMessage
        ].join("\n"),
        {
          backstage_import_id: verified.id,
          report_published_at: verified.verified_at
        }
      );
    }

    return await finish(
      "review_required",
      "review_required",
      "The report requires administrator review. Automatic publishing was not confirmed."
    );

  } catch (error) {
    const errorType =
      error instanceof Error ? error.name : "UnknownError";

    const { data: failedTask } = await db
      .from("ai_assistant_tasks")
      .select("backstage_stage")
      .eq("id", taskId)
      .maybeSingle();

    const failedStage =
      failedTask?.backstage_stage ?? "unknown";

    const rawMessage =
      error instanceof Error ? error.message : "";

    const safePatterns = [
      /^Invalid reporting period$/,
      /^Unexpected reporting period\. Expected \d{4}-\d{2}-\d{2} ~ \d{4}-\d{2}-\d{2}$/,
      /^Invalid spreadsheet size$/,
      /^No readable worksheet$/,
      /^Spreadsheet exceeds validation limits$/,
      /^Spreadsheet contains formulas or error cells$/,
      /^No creator records found$/,
      /^Invalid or potentially rounded creator ID$/,
      /^Duplicate creator ID detected$/,
      /^No eligible creator records$/,
      /^Private report storage failed$/,
      /^Import verification unavailable$/,
      /^Import review verification failed$/,
      /^Report is older than the latest import$/,
      /^Latest import is incomplete$/,
      /^Inconsistent reporting periods$/
    ];

    const safeMessage = safePatterns.some(
      pattern => pattern.test(rawMessage)
    )
      ? rawMessage
      : "Unexpected processing error";

    console.error("Backstage processing interrupted", {
      taskId,
      failedStage,
      errorType,
      safeMessage
    });

    await updateTask({
      status: "review_required",
      backstage_stage: "reconciliation_required",
      backstage_outcome: "processing_uncertain",
      publishing_outcome: "processing_uncertain",
      notification_status: null,
      processing_error:
        `Stage: ${failedStage}. Error: ${safeMessage}. Reconciliation required.`,
      result_summary:
        "The final import outcome could not be confirmed. Do not retry automatically."
    });

    return {
      status: "processing_uncertain",
      taskId
    };
  }
}
