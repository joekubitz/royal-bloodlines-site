import "server-only";

import { createAdminClient } from "@/app/supabase/admin";
import {
  loadMonitoringPeriod,
  loadMonitoringAgents,
} from "./monitoring-data";
import { queueAgentMonitoringReport } from "./monitoring-delivery";

export async function processLarkCreatorMonitoring() {
  const db = createAdminClient();

  const summary = {
    eligibleAgents: 0,
    scheduled: 0,
    recovered: 0,
    claimed: 0,
    queued: 0,
    skipped: 0,
    failed: 0,
  };

  const { data: settings, error: settingsError } = await db
    .from("lark_integration_settings")
    .select("enabled, configuration")
    .eq("feature_key", "creator_monitoring")
    .single();

  if (settingsError) throw settingsError;

  const config = settings.configuration ?? {};

  if (
    !settings.enabled ||
    config.agent_dms !== true
  ) {
    return summary;
  }

  const deliveryTime = String(
    config.delivery_time ?? "10:00"
  );

  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(deliveryTime)) {
    throw new Error("Invalid monitoring delivery time.");
  }

  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Chicago",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date())
      .filter(part => part.type !== "literal")
      .map(part => [part.type, part.value])
  );

  const localTime = `${parts.hour}:${parts.minute}`;

  if (localTime < deliveryTime) return summary;

  const period = await loadMonitoringPeriod(config);

  if (!period) return summary;

  const agents = await loadMonitoringAgents();

  summary.eligibleAgents = agents.length;

  const { data: recovered, error: recoveryError } =
    await db.rpc("recover_lark_monitoring_runs");

  if (recoveryError) throw recoveryError;

  summary.recovered = Number(recovered ?? 0);

  for (const agent of agents) {
    const { data: dailyRun, error: dailyError } =
      await db
        .from("lark_creator_monitoring_runs")
        .select("id")
        .eq("agent_user_id", agent.userId)
        .eq("run_date", period.runDate)
        .in("status", ["pending", "processing", "processed"])
        .limit(1)
        .maybeSingle();

    if (dailyError) throw dailyError;
    if (dailyRun) continue;

    const { data: previous, error: previousError } =
      await db
        .from("lark_creator_monitoring_runs")
        .select("id, status")
        .eq("agent_user_id", agent.userId)
        .eq("import_id", period.importId)
        .in("status", [
          "pending",
          "processing",
          "processed",
          "skipped",
        ])
        .limit(1)
        .maybeSingle();

    if (previousError) throw previousError;

    if (
      config.skip_unchanged_imports === true &&
      previous
    ) {
      continue;
    }

    const { error } = await db
      .from("lark_creator_monitoring_runs")
      .insert({
        agent_user_id: agent.userId,
        import_id: period.importId,
        reporting_month: period.reportingMonth,
        run_date: period.runDate,
        status: "pending",
      });

    if (error?.code === "23505") continue;
    if (error) throw error;

    summary.scheduled++;
  }

  const { error: staleRunError } = await db
    .from("lark_creator_monitoring_runs")
    .update({
      status: "skipped",
      processed_at: new Date().toISOString(),
      last_error: "Monitoring run superseded by newer reporting data.",
    })
    .eq("status", "pending")
    .or(`run_date.neq.${period.runDate},import_id.neq.${period.importId}`);

  if (staleRunError) throw staleRunError;

  const { data: runs, error: claimError } =
    await db.rpc("claim_lark_monitoring_runs", {
      p_limit: 3,
    });

  if (claimError) throw claimError;

  summary.claimed = runs?.length ?? 0;

  for (const run of runs ?? []) {
    try {
      const result = await queueAgentMonitoringReport(
        run.agent_user_id,
        run.id
      );

      const { error: updateError } = await db
        .from("lark_creator_monitoring_runs")
        .update({
          status: result.queued > 0
            ? "processed"
            : "skipped",
          creator_count: result.creatorCount,
          alert_count: result.alertCount,
          notification_queued_count: result.queued,
          processed_at: new Date().toISOString(),
          processing_started_at: null,
          last_error: null,
        })
        .eq("id", run.id)
        .eq("status", "processing")
        .eq("attempts", run.attempts);

      if (updateError) throw updateError;

      summary.queued += result.queued;

      if (!result.queued) summary.skipped++;

    } catch (error) {
      summary.failed++;

      const exhausted = run.attempts >= 3;

      const { error: retryError } = await db
        .from("lark_creator_monitoring_runs")
        .update({
          status: exhausted ? "failed" : "pending",
          processing_started_at: null,
          next_attempt_at: new Date(
            Date.now() +
            run.attempts * 5 * 60 * 1000
          ).toISOString(),
          last_error: "Monitoring processing failed.",
        })
        .eq("id", run.id)
        .eq("status", "processing")
        .eq("attempts", run.attempts);

      if (retryError) {
        console.error(
          "LARK MONITORING RETRY ERROR:",
          retryError
        );
      }

      console.error(
        "LARK MONITORING PROCESSING ERROR:",
        run.id,
        error
      );
    }
  }

  return summary;
}
