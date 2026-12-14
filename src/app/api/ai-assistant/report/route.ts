import { NextRequest, NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/app/supabase/admin";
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

  try {
    const raw = await request.text();

    if (raw.length > 16000) {
      return NextResponse.json(
        { error: "Report too large" },
        { status: 413 }
      );
    }

    let body;

    try {
      body = JSON.parse(raw);
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON" },
        { status: 400 }
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Invalid report body" },
        { status: 400 }
      );
    }

    const statuses = [
      "success",
      "skipped",
      "review_required",
      "failed",
    ];

    if (
      typeof body.external_run_id !== "string" ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(body.external_run_id) ||
      !statuses.includes(body.status)
    ) {
      return NextResponse.json(
        { error: "Invalid report" },
        { status: 400 }
      );
    }

    const count = (value: unknown) =>
      typeof value === "number" &&
      Number.isSafeInteger(value) &&
      value >= 0 &&
      value <= 2147483647
        ? value
        : null;

    const safeText = (value: unknown, max: number) =>
      typeof value === "string"
        ? value.trim().slice(0, max)
        : null;

    const db = createAdminClient();

    const taskType =
      body.task_type === "connection_test"
        ? "connection_test"
        : "backstage_sync";

    const warnings = Array.isArray(body.warnings)
      ? body.warnings
          .filter((v: unknown) => typeof v === "string")
          .slice(0, 20)
          .map((v: string) => v.slice(0, 300))
      : [];

    const row = {
      external_run_id: body.external_run_id,
      task_type: taskType,
      provider: "browser_use",
      status: body.status,
      reporting_period: safeText(body.reporting_period, 100),
      total_records: count(body.total_records),
      imported_records: count(body.imported_records),
      excluded_records: count(body.excluded_records),
      total_diamonds:
        Number.isSafeInteger(body.total_diamonds) &&
        body.total_diamonds >= 0
          ? body.total_diamonds
          : null,
      import_id: safeText(body.import_id, 128),
      summary: safeText(body.summary, 1000),
      warnings,
      cost_usd:
        typeof body.cost_usd === "number" &&
        Number.isFinite(body.cost_usd) &&
        body.cost_usd >= 0 &&
        body.cost_usd < 1000000
          ? body.cost_usd
          : null,
      completed_at: new Date().toISOString(),
      notification_status: "pending",
    };

    const { data: saved, error } = await db
      .from("ai_assistant_runs")
      .insert(row)
      .select("id")
      .single();

    if (error?.code === "23505") {
      const { data: existing, error: lookupError } = await db
        .from("ai_assistant_runs")
        .select("id, status, notification_status")
        .eq("external_run_id", row.external_run_id)
        .single();

      if (lookupError) throw lookupError;

      return NextResponse.json({
        success: true,
        duplicate: true,
        run: existing,
      });
    }

    if (error || !saved) throw error;

    const { error: claimError } = await db
      .from("ai_assistant_runs")
      .update({ notification_status: "sending" })
      .eq("id", saved.id);

    if (claimError) throw claimError;

    const labels: Record<string, string> = {
      success: "SUCCESSFUL",
      skipped: "NO CHANGES",
      review_required: "REVIEW REQUIRED",
      failed: "FAILED",
    };

    const message = [
      "ROYALS AI ASSISTANT",
      "",
      taskType === "connection_test"
        ? "Connection test"
        : "Backstage Analytics Sync",
      `Reported status: ${labels[row.status]}`,
      "",
      row.reporting_period
        ? `Period: ${row.reporting_period}` : "",
      row.total_records !== null
        ? `Total records: ${row.total_records.toLocaleString()}` : "",
      row.imported_records !== null
        ? `Imported: ${row.imported_records.toLocaleString()}` : "",
      row.excluded_records !== null
        ? `Excluded: ${row.excluded_records.toLocaleString()}` : "",
      row.total_diamonds !== null
        ? `Diamonds: ${row.total_diamonds.toLocaleString()}` : "",
      row.cost_usd !== null
        ? `Reported cost: $${row.cost_usd.toFixed(4)}` : "",
      row.summary ?? "",
      ...warnings.map((warning: string) => `Warning: ${warning}`),
      "",
      "https://www.royalsbloodline.com/portal/ai-assistant",
    ].filter(Boolean).join("\n");

    let notificationStatus = "sent";

    try {
      await sendAssistantNotification(message);
    } catch {
      notificationStatus = "uncertain";
    }

    const { error: updateError } = await db
      .from("ai_assistant_runs")
      .update({
        notification_status: notificationStatus,
        notification_sent_at:
          notificationStatus === "sent"
            ? new Date().toISOString()
            : null,
        notification_error:
          notificationStatus === "sent"
            ? null
            : "Delivery not confirmed. Check Lark before resending.",
        updated_at: new Date().toISOString(),
      })
      .eq("id", saved.id);

    return NextResponse.json({
      success: true,
      run_id: saved.id,
      notification_status: notificationStatus,
      history_updated: !updateError,
    });

  } catch {
    return NextResponse.json(
      { error: "Unable to record execution report" },
      { status: 500 }
    );
  }
}
