import "server-only";

import { createAdminClient } from "@/app/supabase/admin";
import { refreshChallengesAfterImport } from "@/lib/agent-challenges/refresh";

import {
  loadVerifiedBackstageReport,
  compareLatestImport
} from "./backstage-staging";

import { evaluateBackstageReport } from "./backstage-policy";
import { validateBackstageWorkbook } from "./backstage-validation";

export async function publishStagedBackstageReport(
  reviewId: string
) {
  const db = createAdminClient();

  const { data: review, error: reviewError } = await db
    .from("ai_backstage_import_reviews")
    .select("*")
    .eq("id", reviewId)
    .single();

  if (reviewError || !review) {
    throw new Error("Backstage review not found");
  }

  if (review.status === "imported") {
    return {
      status: "already_imported",
      importId: review.import_id
    };
  }

  if (
    review.status !== "pending" ||
    !review.expires_at ||
    Date.parse(review.expires_at) <= Date.now()
  ) {
    throw new Error("Report is not awaiting validation");
  }

  const { data: task, error: taskError } = await db
    .from("ai_assistant_tasks")
    .select("id,task_type,status")
    .eq("id", review.task_id)
    .single();

  if (
    taskError ||
    !task ||
    task.task_type !== "backstage_sync" ||
    task.status !== "review_required"
  ) {
    throw new Error("Invalid Backstage assignment");
  }

  const { data: file, error: fileError } = await db.storage
    .from("ai-backstage-reports")
    .download(review.storage_path);

  if (fileError || !file) {
    throw new Error("Staged spreadsheet unavailable");
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  const { createHash } = await import("node:crypto");

  const checksum = createHash("sha256")
    .update(buffer)
    .digest("hex");

  if (
    checksum !== review.file_sha256 ||
    buffer.length !== Number(review.file_size_bytes)
  ) {
    throw new Error("Spreadsheet integrity check failed");
  }

  const report = validateBackstageWorkbook(buffer);

  if (
    report.fingerprint !== review.report_fingerprint ||
    report.dataPeriod !== review.data_period ||
    report.totalRecords !== review.total_records ||
    report.eligibleRecords !== review.eligible_records ||
    report.excludedRecords !== review.excluded_records ||
    report.totalDiamonds !== Number(review.total_diamonds)
  ) {
    throw new Error("Validated report does not match staged report");
  }

  const policy = await evaluateBackstageReport(report);

  const now = new Date().toISOString();

  const audit = {
    validation_result: policy,
    validation_policy_version: policy.policyVersion,
    publishing_decision: policy.decision,
    decision_reason: policy.reason,
    decision_at: now
  };

  if (policy.decision !== "auto_publish") {
    const { error } = await db
      .from("ai_backstage_import_reviews")
      .update(audit)
      .eq("id", reviewId)
      .eq("status", "pending");

    if (error) {
      throw new Error("Unable to record publishing decision");
    }

    return {
      status: policy.decision,
      reason: policy.reason
    };
  }

  const { data: settings, error: settingsError } = await db
    .from("ai_assistant_settings")
    .select("backstage_authorized_by,backstage_authorized_at")
    .eq("id", 1)
    .single();

  if (
    settingsError ||
    !settings?.backstage_authorized_by ||
    !settings.backstage_authorized_at
  ) {
    throw new Error("Publishing authorization unavailable");
  }

  const { data: allowed, error: authorizationError } =
    await db.rpc("ai_backstage_auto_publish_allowed");

  if (authorizationError || allowed !== true) {
    throw new Error("Automatic publishing is disabled");
  }

  const { data: approved, error: approvalError } = await db
    .from("ai_backstage_import_reviews")
    .update({
      ...audit,
      status: "approved",
      approval_mode: "automatic",
      reviewed_by: settings.backstage_authorized_by,
      reviewed_at: now,
      automatically_approved_at: now,
      previous_import_id: policy.previousImportId
    })
    .eq("id", reviewId)
    .eq("status", "pending")
    .gt("expires_at", now)
    .select("id")
    .maybeSingle();

  if (approvalError || !approved) {
    throw new Error("Unable to claim automatic approval");
  }

  const verified = await loadVerifiedBackstageReport(reviewId);

  const comparison = await compareLatestImport(verified.report);

  if (
    comparison.identical ||
    comparison.previousImportId !== policy.previousImportId
  ) {
    throw new Error("Analytics changed during validation");
  }

  const { data: result, error: importError } = await db.rpc(
    "ai_backstage_commit_import",
    {
      p_task_id: review.task_id,
      p_review_id: reviewId,
      p_data_period: verified.report.dataPeriod,
      p_fingerprint: verified.report.fingerprint,
      p_rows: verified.report.rows,
      p_expected_count: verified.report.eligibleRecords,
      p_expected_diamonds: verified.report.totalDiamonds
    }
  );

  if (importError) {
    throw new Error("Transactional Backstage import failed");
  }

  if (
    result?.status !== "imported" ||
    result?.verified !== true
  ) {
    return {
      status: result?.status ?? "review_required",
      importId: result?.import_id ?? null
    };
  }

  let challengeRefresh = {
    refreshed: 0,
    failed: 0,
    skipped: true
  };

  try {
    challengeRefresh = await refreshChallengesAfterImport(
      result.import_id,
      verified.report.dataPeriod
    );
  } catch {
    challengeRefresh = {
      refreshed: 0,
      failed: 1,
      skipped: false
    };
  }

  const { error: trackingError } = await db
    .from("ai_backstage_import_reviews")
    .update({
      processed_at: new Date().toISOString(),
      challenge_refresh: challengeRefresh
    })
    .eq("id", reviewId)
    .eq("status", "imported");

  return {
    status: "imported",
    importId: result.import_id,
    dataPeriod: verified.report.dataPeriod,
    creatorCount: verified.report.eligibleRecords,
    excludedRecords: verified.report.excludedRecords,
    totalDiamonds: verified.report.totalDiamonds,
    warnings: verified.report.warnings,
    challengeRefresh,
    trackingUpdated: !trackingError
  };
}
