import "server-only";
import { createAdminClient } from "@/app/supabase/admin";
import {
  generateAgentPerformanceReport,
} from "@/app/lib/lark/reports";

export async function queueAgentPerformanceReport({
  userId,
  trigger,
  scheduleKey,
  requestId,
}: {
  userId: string;
  trigger: "manual" | "scheduled";
  scheduleKey?: string;
  requestId?: string;
}) {
  const db = createAdminClient();

  const { data: settings, error: settingsError } =
    await db
      .from("lark_integration_settings")
      .select("enabled, configuration")
      .eq("feature_key", "agent_performance_reports")
      .single();

  if (settingsError) throw settingsError;

  if (!settings?.enabled) {
    throw new Error("Agent performance reports are disabled.");
  }

  if (trigger === "scheduled" && !scheduleKey) {
    throw new Error("A schedule key is required.");
  }

  if (
    trigger === "manual" &&
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      .test(requestId ?? "")
  ) {
    throw new Error("A valid request ID is required.");
  }

  const report =
    await generateAgentPerformanceReport(userId);

  const { data: link, error: linkError } = await db
    .from("lark_user_links")
    .select("lark_open_id")
    .eq("user_id", userId)
    .eq("enabled", true)
    .maybeSingle();

  if (linkError) throw linkError;

  if (!link?.lark_open_id) {
    throw new Error(
      "This agent does not have an enabled Lark connection."
    );
  }

  // Avoid repeating unchanged scheduled reports.
  if (
    trigger === "scheduled" &&
    settings.configuration?.skip_unchanged_imports !== false
  ) {
    const { count, error } = await db
      .from("lark_notification_queue")
      .select("id", { count: "exact", head: true })
      .eq("notification_type", "agent_performance_reports")
      .eq("report_agent_user_id", userId)
      .eq("report_import_id", report.importId)
      .eq("report_manager", report.manager)
      .eq("recipient_id", link.lark_open_id)
      .in("status", ["pending", "processing", "sent"]);

    if (error) throw error;

    if (count) {
      return {
        queued: false,
        skipped: true,
        reason: "This analytics import was already queued or delivered.",
      };
    }
  }

  const dedupeKey =
    trigger === "scheduled"
      ? `agent-report:${userId}:scheduled:${scheduleKey}`
      : `agent-report:${userId}:manual:${requestId}`;

  const { data, error } = await db
    .from("lark_notification_queue")
    .insert({
      notification_type: "agent_performance_reports",
      recipient_type: "open_id",
      recipient_id: link.lark_open_id,
      title: report.title,
      message: report.message,
      href: report.href,
      dedupe_key: dedupeKey,
      status: "pending",
      report_agent_user_id: userId,
      report_import_id: report.importId,
      report_manager: report.manager,
      report_trigger: trigger,
      report_schedule_key:
        trigger === "scheduled" ? scheduleKey : null,
    })
    .select("id")
    .single();

  if (error?.code === "23505") {
    return {
      queued: false,
      skipped: true,
      reason: "This report request already exists.",
    };
  }

  if (error) throw error;

  return {
    queued: true,
    skipped: false,
    queueId: data.id,
    manager: report.manager,
    reportingPeriod: report.reportingPeriod,
  };
}
