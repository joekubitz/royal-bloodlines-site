import "server-only";
import { createAdminClient } from "@/app/supabase/admin";
import {
  queueAgentPerformanceReport,
} from "@/app/lib/lark/report-delivery";

const weekdays = [
  "Sun", "Mon", "Tue", "Wed",
  "Thu", "Fri", "Sat",
];

export async function generateScheduledAgentReports(
  now = new Date()
) {
  const db = createAdminClient();

  const summary = {
    enabled: false,
    due: false,
    eligible: 0,
    queued: 0,
    skipped: 0,
    failed: 0,
  };

  const { data: settings, error: settingsError } =
    await db
      .from("lark_integration_settings")
      .select("enabled, configuration")
      .eq("feature_key", "agent_performance_reports")
      .single();

  if (settingsError) throw settingsError;

  if (!settings?.enabled) return summary;

  summary.enabled = true;

  const config = settings.configuration ?? {};

  const frequency = config.frequency;
  const deliveryTime = config.delivery_time;
  const deliveryDay = config.delivery_day;

  if (
    !["daily", "weekly", "monthly"].includes(frequency) ||
    typeof deliveryTime !== "string" ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(deliveryTime)
  ) {
    throw new Error("Invalid report schedule.");
  }

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);

  const local = Object.fromEntries(
    parts.map(part => [part.type, part.value])
  );

  const localDate =
    `${local.year}-${local.month}-${local.day}`;

  const localTime =
    `${local.hour}:${local.minute}`;

  if (
    frequency === "weekly" &&
    weekdays.indexOf(local.weekday) !== deliveryDay
  ) {
    return summary;
  }

  if (
    frequency === "monthly" &&
    local.day !== "01"
  ) {
    return summary;
  }

  // Allow same-day recovery if the exact scheduled
  // minute is missed.
  if (localTime < deliveryTime) {
    return summary;
  }

  summary.due = true;

  const scheduleKey =
    `${frequency}:${localDate}`;

  const { data: access, error: accessError } =
    await db
      .from("analytics_agent_access")
      .select("user_id, backstage_manager")
      .eq("status", "active");

  if (accessError) throw accessError;

  const { data: roles, error: roleError } =
    await db
      .from("user_roles")
      .select("user_id")
      .eq("role", "agent")
      .eq("status", "active");

  if (roleError) throw roleError;

  const { data: links, error: linkError } =
    await db
      .from("lark_user_links")
      .select("user_id")
      .eq("enabled", true);

  if (linkError) throw linkError;

  const activeAgents = new Set(
    (roles ?? []).map(row => row.user_id)
  );

  const linkedAgents = new Set(
    (links ?? []).map(row => row.user_id)
  );

  const agents = Array.from(new Set(
    (access ?? [])
      .filter(agent =>
        agent.backstage_manager &&
        activeAgents.has(agent.user_id) &&
        linkedAgents.has(agent.user_id)
      )
      .map(agent => agent.user_id)
  ));

  summary.eligible = agents.length;

  for (const userId of agents) {
    let runId: string | null = null;
    let attempts = 0;
    let maxAttempts = 3;

    try {
      const { error: seedError } = await db
        .from("lark_report_schedule_runs")
        .upsert({
          agent_user_id: userId,
          schedule_key: scheduleKey,
        }, {
          onConflict: "agent_user_id,schedule_key",
          ignoreDuplicates: true,
        });

      if (seedError) throw seedError;

      const { data: run, error: runError } = await db
        .from("lark_report_schedule_runs")
        .select("*")
        .eq("agent_user_id", userId)
        .eq("schedule_key", scheduleKey)
        .single();

      if (runError) throw runError;

      if (
        ["queued", "skipped", "failed"].includes(run.status)
      ) {
        summary.skipped++;
        continue;
      }

      if (
        run.status === "processing" &&
        run.processing_started_at &&
        Date.now() -
          new Date(run.processing_started_at).getTime()
          < 10 * 60 * 1000
      ) {
        summary.skipped++;
        continue;
      }

      if (run.attempts >= run.max_attempts) {
        const { error } = await db
          .from("lark_report_schedule_runs")
          .update({
            status: "failed",
            processing_started_at: null,
            last_error: "Maximum attempts reached.",
            updated_at: new Date().toISOString(),
          })
          .eq("id", run.id);

        if (error) throw error;

        summary.failed++;
        continue;
      }

      if (
        new Date(run.next_attempt_at).getTime() > Date.now()
      ) {
        summary.skipped++;
        continue;
      }

      attempts = run.attempts + 1;
      maxAttempts = run.max_attempts;

      const { data: claimed, error: claimError } =
        await db
          .from("lark_report_schedule_runs")
          .update({
            status: "processing",
            attempts,
            processing_started_at:
              new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq("id", run.id)
          .eq("attempts", run.attempts)
          .eq("status", run.status)
          .select("id")
          .maybeSingle();

      if (claimError) throw claimError;

      if (!claimed) {
        summary.skipped++;
        continue;
      }

      runId = claimed.id;

      const result = await queueAgentPerformanceReport({
        userId,
        trigger: "scheduled",
        scheduleKey,
      });

      const { error: finishError } = await db
        .from("lark_report_schedule_runs")
        .update({
          status: result.queued ? "queued" : "skipped",
          queue_id: result.queued
            ? result.queueId
            : null,
          processing_started_at: null,
          last_error: result.queued
            ? null
            : result.reason,
          updated_at: new Date().toISOString(),
        })
        .eq("id", runId)
        .eq("attempts", attempts);

      if (finishError) throw finishError;

      if (result.queued) {
        summary.queued++;
      } else {
        summary.skipped++;
      }

    } catch (error) {
      summary.failed++;

      if (runId) {
        const exhausted = attempts >= maxAttempts;

        const { error: retryError } = await db
          .from("lark_report_schedule_runs")
          .update({
            status: exhausted ? "failed" : "pending",
            processing_started_at: null,
            next_attempt_at: new Date(
              Date.now() + attempts * 10 * 60 * 1000
            ).toISOString(),
            last_error: "Report generation failed.",
            updated_at: new Date().toISOString(),
          })
          .eq("id", runId)
          .eq("attempts", attempts);

        if (retryError) {
          console.error(
            "LARK REPORT RETRY UPDATE ERROR:",
            retryError
          );
        }
      }

      console.error(
        "SCHEDULED LARK REPORT ERROR:",
        userId,
        error
      );
    }
  }

  return summary;
}
