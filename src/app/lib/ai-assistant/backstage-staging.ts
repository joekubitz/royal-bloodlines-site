import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { createAdminClient } from "@/app/supabase/admin";
import { validateBackstageWorkbook } from "./backstage-validation";
import { parseReportPeriod } from "@/lib/agent-challenges/periods";

const BUCKET = "ai-backstage-reports";

const FIELDS = [
  "creator_id",
  "username",
  "manager",
  "days_since_joining",
  "diamonds",
  "live_duration",
  "live_days",
  "matches",
  "diamonds_from_matches",
  "last_month_diamonds",
  "last_month_hours",
  "last_month_days"
] as const;

type Report = ReturnType<typeof validateBackstageWorkbook>;

function checksum(buffer: Buffer) {
  return createHash("sha256")
    .update(buffer)
    .digest("hex");
}

function canonicalRow(row: Record<string, unknown>) {
  return FIELDS.map(field => {
    const value = row[field];

    if (field === "creator_id" || field === "username") {
      return String(value ?? "").trim();
    }

    if (field === "manager") {
      return String(value ?? "").trim() || null;
    }

    if (value === null || value === undefined || value === "") {
      return null;
    }

    const number = Number(value);

    if (!Number.isFinite(number)) {
      throw new Error("Invalid stored creator metric");
    }

    if (
      field === "live_duration" ||
      field === "last_month_hours"
    ) {
      return Math.round(number * 3600);
    }

    return number;
  });
}

function comparisonHash(
  rows: Record<string, unknown>[]
) {
  const normalized = rows
    .map(canonicalRow)
    .sort((a, b) =>
      String(a[0]).localeCompare(String(b[0]))
    );

  return createHash("sha256")
    .update(JSON.stringify(normalized))
    .digest("hex");
}

export function assertFreshReport(report: Report) {
  const period = parseReportPeriod(report.dataPeriod);

  if (!period) {
    throw new Error("Invalid reporting period");
  }

  const localDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());

  const yesterday = new Date(
    localDate + "T00:00:00Z"
  );

  yesterday.setUTCDate(yesterday.getUTCDate() - 1);

  const expectedEnd =
    yesterday.toISOString().slice(0, 10);

  const expectedStart =
    expectedEnd.slice(0, 7) + "-01";

  if (
    period.start !== expectedStart ||
    period.end !== expectedEnd
  ) {
    throw new Error(
      `Unexpected reporting period. Expected ${expectedStart} ~ ${expectedEnd}`
    );
  }
}

export async function compareLatestImport(report: Report) {
  const db = createAdminClient();

  const { data: latest, error } = await db
    .from("backstage_imports")
    .select("id,data_period,creator_count,imported_at")
    .or("is_monthly_snapshot.is.null,is_monthly_snapshot.eq.false")
    .order("imported_at", { ascending: false, nullsFirst: false })
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(error.message);

  if (!latest) {
    return {
      identical: false,
      previousImportId: null
    };
  }

  const oldPeriod = parseReportPeriod(latest.data_period);
  const newPeriod = parseReportPeriod(report.dataPeriod);

  if (!oldPeriod || !newPeriod) {
    throw new Error("Unable to compare reporting periods");
  }

  if (oldPeriod.end > newPeriod.end) {
    throw new Error("Report is older than the latest import");
  }

  if (
    oldPeriod.start !== newPeriod.start ||
    oldPeriod.end !== newPeriod.end ||
    latest.creator_count !== report.eligibleRecords
  ) {
    return {
      identical: false,
      previousImportId: latest.id
    };
  }

  const existing: Record<string, unknown>[] = [];

  for (let offset = 0; offset < 10000; offset += 500) {
    const { data, error: rowsError } = await db
      .from("backstage_creator_stats")
      .select(FIELDS.join(","))
      .eq("import_id", latest.id)
      .order("id")
      .range(offset, offset + 499);

    if (rowsError) throw new Error(rowsError.message);

    const batch = (data ?? []) as unknown as
      Record<string, unknown>[];

    existing.push(...batch);

    if (batch.length < 500) break;
  }

  if (existing.length !== latest.creator_count) {
    throw new Error("Latest import is incomplete");
  }

  return {
    identical:
      comparisonHash(existing) ===
      comparisonHash(report.rows),
    previousImportId: latest.id
  };
}

export async function stageBackstageReport(
  taskId: string,
  buffer: Buffer,
  filename: string
) {
  const db = createAdminClient();

  const { data: task, error: taskError } = await db
    .from("ai_assistant_tasks")
    .select("id,task_type,status")
    .eq("id", taskId)
    .single();

  if (
    taskError ||
    !task ||
    task.task_type !== "backstage_sync" ||
    task.status !== "review_required"
  ) {
    throw new Error("Assignment is not eligible for staging");
  }

  if (!filename.toLowerCase().endsWith(".xlsx")) {
    throw new Error("Only XLSX reports are supported");
  }

  const report = validateBackstageWorkbook(buffer);

  assertFreshReport(report);

  const comparison = await compareLatestImport(report);

  if (comparison.identical) {
    return {
      status: "duplicate",
      previousImportId: comparison.previousImportId,
      dataPeriod: report.dataPeriod,
      creatorCount: report.eligibleRecords,
      totalDiamonds: report.totalDiamonds
    };
  }

  const reviewId = randomUUID();
  const path = `${taskId}/${reviewId}.xlsx`;
  const fileHash = checksum(buffer);

  const { error: uploadError } = await db.storage
    .from(BUCKET)
    .upload(path, buffer, {
      contentType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      upsert: false
    });

  if (uploadError) {
    throw new Error("Private report storage failed");
  }

  const { error: reviewError } = await db
    .from("ai_backstage_import_reviews")
    .insert({
      id: reviewId,
      task_id: taskId,
      previous_import_id: comparison.previousImportId,
      report_fingerprint: report.fingerprint,
      data_period: report.dataPeriod,
      total_records: report.totalRecords,
      eligible_records: report.eligibleRecords,
      excluded_records: report.excludedRecords,
      total_diamonds: report.totalDiamonds,
      warnings: report.warnings,
      storage_path: path,
      file_sha256: fileHash,
      original_filename: filename
        .split(/[\\/]/)
        .pop()
        ?.slice(0, 200),
      file_size_bytes: buffer.length,
      expires_at: new Date(
        Date.now() + 24 * 60 * 60 * 1000
      ).toISOString(),
      status: "pending"
    });

  if (reviewError) {
    await db.storage.from(BUCKET).remove([path]);

    throw new Error("Unable to create import review");
  }

  return {
    status: "review_required",
    reviewId,
    dataPeriod: report.dataPeriod,
    totalRecords: report.totalRecords,
    eligibleRecords: report.eligibleRecords,
    excludedRecords: report.excludedRecords,
    totalDiamonds: report.totalDiamonds,
    warnings: report.warnings
  };
}

export async function loadVerifiedBackstageReport(
  reviewId: string
) {
  const db = createAdminClient();

  const { data: review, error } = await db
    .from("ai_backstage_import_reviews")
    .select("*")
    .eq("id", reviewId)
    .single();

  if (
    error ||
    !review ||
    review.status !== "approved" ||
    !review.storage_path ||
    !review.file_sha256 ||
    !review.expires_at ||
    Date.parse(review.expires_at) <= Date.now()
  ) {
    throw new Error("Report approval is unavailable or expired");
  }

  const { data: file, error: downloadError } =
    await db.storage
      .from(BUCKET)
      .download(review.storage_path);

  if (downloadError || !file) {
    throw new Error("Unable to retrieve staged report");
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  if (
    checksum(buffer) !== review.file_sha256 ||
    buffer.length !== review.file_size_bytes
  ) {
    throw new Error("Stored spreadsheet integrity check failed");
  }

  const report = validateBackstageWorkbook(buffer);

  assertFreshReport(report);

  if (
    report.fingerprint !== review.report_fingerprint ||
    report.dataPeriod !== review.data_period ||
    report.eligibleRecords !== review.eligible_records ||
    report.totalDiamonds !== Number(review.total_diamonds) ||
    report.totalRecords !== review.total_records ||
    report.excludedRecords !== review.excluded_records
  ) {
    throw new Error("Approved report no longer matches validation");
  }

  return { review, report };
}
