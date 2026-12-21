import "server-only";

import { createAdminClient } from "@/app/supabase/admin";
import { sendAssistantNotification } from "./lark";

export async function notifyBackstageOutcome() {
  const db = createAdminClient();

  const { data: task, error } = await db
    .from("ai_assistant_tasks")
    .select("*")
    .eq("task_type", "backstage_sync")
    .not("backstage_outcome", "is", null)
    .is("notification_status", null)
    .order("updated_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  if (!task) return { status: "no_pending_notification" };

  const headings: Record<string, string> = {
    imported_verified: "SUCCESS — Analytics Imported",
    skipped_duplicate: "SKIPPED — No Changes",
    review_required: "ATTENTION — Report Requires Review",
    authorization_required: "ATTENTION — Authorization Required",
    export_failed: "FAILED — Backstage Export",
    missed_window: "SKIPPED — Execution Window Expired",
    report_rejected: "CANCELLED — Report Rejected",
    report_expired: "CANCELLED — Report Expired",
    emergency_paused: "PAUSED — Emergency Stop",
    processing_uncertain: "ATTENTION — Reconciliation Required",
    launch_uncertain: "ATTENTION — Execution Unconfirmed"
  };

  const heading =
    headings[task.backstage_outcome] ||
    "ATTENTION — Backstage Assignment";

  const lines = [
    "ROYALS AI ASSISTANT",
    "",
    heading,
    "",
    task.title === "Manual Backstage Analytics Sync"
      ? "Assignment: Manual Backstage Analytics Sync"
      : "Assignment: Daily Backstage Analytics Sync",
    task.title === "Manual Backstage Analytics Sync"
      ? "Trigger: Administrator requested"
      : "Schedule: 9:05 AM Central"
  ];

  if (task.backstage_outcome === "processing_uncertain" ||
      task.backstage_outcome === "launch_uncertain" ||
      task.backstage_outcome === "authorization_required" ||
      task.backstage_outcome === "review_required") {
    lines.push(
      "",
      "Automatic execution may be blocked until this assignment is resolved.",
      `Assignment ID: ${task.id}`,
      `Current stage: ${task.backstage_stage ?? "Unknown"}`
    );

    if (
      typeof task.processing_error === "string" &&
      task.processing_error.startsWith("Stage: ")
    ) {
      lines.push(task.processing_error.slice(0, 400));
    }
  }

  if (task.backstage_outcome === "missed_window") {
    if (
      typeof task.processing_error === "string" &&
      task.processing_error.startsWith("Preflight: ")
    ) {
      lines.push(
        "",
        `Last recorded blocker: ${task.processing_error.slice(11, 300)}`
      );
    }

    const { data: blocker } = await db
      .from("ai_assistant_tasks")
      .select("id,status,backstage_stage")
      .eq("task_type", "backstage_sync")
      .in("status", ["launching", "review_required", "running"])
      .neq("id", task.id)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (blocker) {
      lines.push(
        "",
        `Current blocking assignment: ${blocker.id}`,
        `Blocking status: ${blocker.status}`,
        `Blocking stage: ${blocker.backstage_stage ?? "Unknown"}`
      );
    }
  }

  if (task.backstage_review_id) {
    const { data: review, error: reviewError } = await db
      .from("ai_backstage_import_reviews")
      .select("data_period,total_records,eligible_records,excluded_records,total_diamonds,challenge_refresh,status")
      .eq("id", task.backstage_review_id)
      .eq("task_id", task.id)
      .single();

    if (reviewError || !review) {
      lines.push("Report details: Verification unavailable");
    } else {
      lines.push(
        "",
        `Reporting period: ${review.data_period}`,
        `Total records: ${Number(review.total_records).toLocaleString("en-US")}`,
        `Eligible creators: ${Number(review.eligible_records).toLocaleString("en-US")}`,
        `Excluded records: ${Number(review.excluded_records).toLocaleString("en-US")}`,
        `Diamonds: ${Number(review.total_diamonds).toLocaleString("en-US")}`,
        `Review status: ${review.status}`
      );

      if (review.challenge_refresh) {
        lines.push(
          `Challenges refreshed: ${review.challenge_refresh.refreshed ?? "Unknown"}`,
          `Challenge refresh failures: ${review.challenge_refresh.failed ?? "Unknown"}`
        );
      }
    }
  }

  if (task.backstage_import_id) {
    lines.push(`Verified import: ${task.backstage_import_id}`);
  }

  if (task.started_at && task.completed_at) {
    const seconds = Math.max(
      0,
      Math.round(
        (new Date(task.completed_at).getTime() -
          new Date(task.started_at).getTime()) / 1000
      )
    );

    lines.push(
      `Duration: ${Math.floor(seconds / 60)}m ${seconds % 60}s`
    );
  }

  if (task.total_cost_usd != null) {
    lines.push(
      `Total cost: $${Number(task.total_cost_usd).toFixed(4)}`
    );
  } else if (task.actual_cost_usd != null) {
    lines.push(
      `AI/search cost: $${Number(task.actual_cost_usd).toFixed(4)}`,
      "Final browser billing pending."
    );
  }

  lines.push(
    "",
    task.browser_closed_at
      ? "Browser shutdown: Confirmed"
      : !task.started_at &&
        !task.provider_run_id &&
        !task.provider_session_id &&
        !task.provider_workspace_id
        ? "Browser status: Not launched"
        : "Browser shutdown: Unconfirmed",
    "",
    "View AI Assistant:",
    "https://www.royalsbloodline.com/portal/ai-assistant"
  );

  const { data: claimed, error: claimError } = await db
    .from("ai_assistant_tasks")
    .update({
      notification_status: "sending",
      updated_at: new Date().toISOString()
    })
    .eq("id", task.id)
    .is("notification_status", null)
    .select("id")
    .maybeSingle();

  if (claimError) throw claimError;
  if (!claimed) return { status: "already_claimed" };

  let deliveryStatus = "sent";

  try {
    await sendAssistantNotification(lines.join("\n"));
  } catch {
    deliveryStatus = "uncertain";
  }

  const { error: trackingError } = await db
    .from("ai_assistant_tasks")
    .update({
      notification_status: deliveryStatus,
      updated_at: new Date().toISOString()
    })
    .eq("id", task.id)
    .eq("notification_status", "sending");

  if (trackingError) throw trackingError;

  return {
    status: deliveryStatus,
    taskId: task.id
  };
}
