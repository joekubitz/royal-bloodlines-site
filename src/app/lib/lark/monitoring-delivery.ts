import "server-only";

import { createHash } from "node:crypto";
import { createAdminClient } from "@/app/supabase/admin";
import {
  loadMonitoringAgents,
  loadAgentMonitoringData,
} from "./monitoring-data";
import { syncMonitoringAlertHistory } from "./monitoring-history";
import { generateMonitoringMessage } from "./monitoring-messages";

export async function queueAgentMonitoringReport(
  agentUserId: string,
  runId: string
) {
  const db = createAdminClient();

  const result = {
    queued: 0,
    creatorCount: 0,
    alertCount: 0,
    displayedAlertCount: 0,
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
    return result;
  }

  const agents = await loadMonitoringAgents();

  const agent = agents.find(
    row => row.userId === agentUserId
  );

  if (!agent) return result;

  const { data: run, error: runError } = await db
    .from("lark_creator_monitoring_runs")
    .select("*")
    .eq("id", runId)
    .eq("agent_user_id", agentUserId)
    .single();

  if (runError) throw runError;

  if (run.status !== "processing") {
    return result;
  }

  const { data: existing, error: existingError } =
    await db
      .from("lark_notification_queue")
      .select("id, status, monitoring_run_id")
      .eq("notification_type", "creator_monitoring")
      .eq("monitoring_agent_user_id", agentUserId)
      .in("status", ["pending", "processing"])
      .limit(1)
      .maybeSingle();

  if (existingError) throw existingError;

  if (existing) {
    result.queued =
      existing.monitoring_run_id === runId ? 1 : 0;

    return result;
  }

  const monitoring = await loadAgentMonitoringData(
    agent,
    config
  );

  if (!monitoring) return result;

  if (
    monitoring.period.importId !== run.import_id ||
    monitoring.period.reportingMonth !==
      run.reporting_month ||
    monitoring.period.runDate !== run.run_date
  ) {
    return result;
  }

  result.creatorCount = monitoring.creatorCount;

  if (!monitoring.creatorCount) return result;

  const history = await syncMonitoringAlertHistory(
    monitoring,
    config
  );

  result.alertCount = history.eligible;

  if (!history.eligibleAlerts.length) {
    return result;
  }

  const generated = generateMonitoringMessage({
    agentUserId,
    importId: monitoring.period.importId,
    reportingStart: monitoring.period.reportingStart,
    reportingEnd: monitoring.period.reportingEnd,
    creatorCount: monitoring.creatorCount,
    alerts: history.eligibleAlerts,
  });

  if (!generated) return result;

  result.displayedAlertCount =
    generated.displayedAlertCount;

  const dedupeKey = createHash("sha256")
    .update(JSON.stringify([
      "creator_monitoring",
      agentUserId,
      runId,
    ]))
    .digest("hex");

  const { error } = await db
    .from("lark_notification_queue")
    .insert({
      notification_type: "creator_monitoring",
      recipient_type: "open_id",
      recipient_id: agent.openId,
      title: generated.title,
      message: generated.message,
      href: generated.href,
      dedupe_key: `monitoring:${dedupeKey}`,
      monitoring_run_id: runId,
      monitoring_agent_user_id: agentUserId,
      monitoring_import_id: monitoring.period.importId,
      monitoring_manager: agent.manager,
      monitoring_revision: generated.revision,
      monitoring_alert_snapshot:
        generated.includedAlerts,
      monitoring_eligible_snapshot:
        history.eligibleAlerts,
      status: "pending",
    });

  if (error?.code === "23505") {
    const { data: duplicate, error: lookupError } =
      await db
        .from("lark_notification_queue")
        .select("id")
        .eq("monitoring_run_id", runId)
        .maybeSingle();

    if (lookupError) throw lookupError;

    result.queued = duplicate ? 1 : 0;

    return result;
  }

  if (error) throw error;

  result.queued = 1;

  return result;
}
