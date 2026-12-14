import "server-only";

import { createAdminClient } from "@/app/supabase/admin";
import { validateBackstageWorkbook } from "./backstage-validation";
import {
  assertFreshReport,
  compareLatestImport
} from "./backstage-staging";

type Report = ReturnType<typeof validateBackstageWorkbook>;

export async function evaluateBackstageReport(report: Report) {
  const db = createAdminClient();

  const { data: settings, error } = await db
    .from("ai_assistant_settings")
    .select(`
      backstage_auto_publish,
      backstage_import_enabled,
      backstage_access_authorized,
      backstage_allow_missing_usernames,
      backstage_allow_missing_historical
    `)
    .eq("id", 1)
    .single();

  if (error || !settings) {
    throw new Error("Unable to load publishing policy");
  }

  assertFreshReport(report);

  if (
    report.eligibleRecords < 1 ||
    report.totalRecords !==
      report.eligibleRecords + report.excludedRecords
  ) {
    throw new Error("Invalid report record counts");
  }

  if (
    !Number.isSafeInteger(report.totalDiamonds) ||
    report.totalDiamonds < 0 ||
    !Number.isFinite(report.totalLiveHours) ||
    report.totalLiveHours < 0
  ) {
    throw new Error("Invalid report totals");
  }

  const comparison = await compareLatestImport(report);

  const details = {
    policyVersion: 2,
    dataPeriod: report.dataPeriod,
    fingerprint: report.fingerprint,
    totalRecords: report.totalRecords,
    eligibleRecords: report.eligibleRecords,
    excludedRecords: report.excludedRecords,
    totalDiamonds: report.totalDiamonds,
    totalLiveHours: report.totalLiveHours,
    previousImportId: comparison.previousImportId,
    warnings: report.warnings,
    warningCodes: report.warningCodes
  };

  if (comparison.identical) {
    return {
      ...details,
      decision: "skip_duplicate" as const,
      reason: "Report matches the latest saved import"
    };
  }

  if (
    report.excludedRecords > 0 &&
    !settings.backstage_allow_missing_usernames
  ) {
    return {
      ...details,
      decision: "review_required" as const,
      reason: "Report contains missing creator usernames"
    };
  }

  const allowedWarnings = new Set<string>();

  if (settings.backstage_allow_missing_usernames === true) {
    allowedWarnings.add("MISSING_USERNAMES");
  }

  if (settings.backstage_allow_missing_historical === true) {
    allowedWarnings.add("MISSING_HISTORICAL_METRICS");
  }

  const unapprovedWarnings = report.warningCodes.filter(
    (code) => !allowedWarnings.has(code)
  );

  if (
    report.warningCodes.length !== report.warnings.length ||
    unapprovedWarnings.length > 0
  ) {
    return {
      ...details,
      decision: "review_required" as const,
      reason: "Report contains warnings outside the approved publishing policy"
    };
  }

  const { data: authorized, error: authError } =
    await db.rpc("ai_backstage_auto_publish_allowed");

  if (authError) {
    throw new Error("Publishing authorization check failed");
  }

  if (authorized !== true) {
    return {
      ...details,
      decision: "review_required" as const,
      reason: "Automatic publishing is not authorized or enabled"
    };
  }

  return {
    ...details,
    decision: "auto_publish" as const,
    reason: "Report passed validation and publishing policy"
  };
}
