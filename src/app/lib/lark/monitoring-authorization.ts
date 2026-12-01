import "server-only";

import { createAdminClient } from "@/app/supabase/admin";
import {
  loadMonitoringAgents,
  loadAgentMonitoringData,
} from "./monitoring-data";
import { generateMonitoringMessage } from "./monitoring-messages";
import type { MonitoringAlert } from "./creator-monitoring";

export async function authorizeLarkMonitoringReport(
  job: { id: string }
): Promise<boolean> {
  const db = createAdminClient();

  const { data: queued, error: queueError } = await db
    .from("lark_notification_queue")
    .select("*")
    .eq("id", job.id)
    .maybeSingle();

  if (queueError) throw queueError;

  if (
    !queued ||
    queued.status !== "processing" ||
    queued.notification_type !== "creator_monitoring" ||
    queued.recipient_type !== "open_id" ||
    !queued.monitoring_agent_user_id ||
    !queued.monitoring_import_id ||
    !queued.monitoring_run_id ||
    !queued.monitoring_manager ||
    !queued.monitoring_revision ||
    !Array.isArray(queued.monitoring_alert_snapshot) ||
    !Array.isArray(queued.monitoring_eligible_snapshot)
  ) {
    return false;
  }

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
    return false;
  }

  const agents = await loadMonitoringAgents();

  const agent = agents.find(row =>
    row.userId === queued.monitoring_agent_user_id &&
    row.manager === queued.monitoring_manager &&
    row.openId === queued.recipient_id
  );

  if (!agent) return false;

  const { data: run, error: runError } = await db
    .from("lark_creator_monitoring_runs")
    .select("*")
    .eq("id", queued.monitoring_run_id)
    .maybeSingle();

  if (runError) throw runError;

  if (
    !run ||
    run.agent_user_id !== agent.userId ||
    run.import_id !== queued.monitoring_import_id ||
    !["processing", "processed"].includes(run.status)
  ) {
    return false;
  }

  const monitoring = await loadAgentMonitoringData(
    agent,
    config
  );

  if (
    !monitoring ||
    monitoring.period.importId !==
      queued.monitoring_import_id ||
    monitoring.period.reportingMonth !==
      run.reporting_month ||
    monitoring.period.runDate !== run.run_date
  ) {
    return false;
  }

  const snapshot =
    queued.monitoring_eligible_snapshot as MonitoringAlert[];

  if (!snapshot.length) return false;

  const currentAlerts = new Map(
    monitoring.alerts.map(alert => [
      `${alert.username}:${alert.type}`,
      alert,
    ])
  );

  const verifiedAlerts: MonitoringAlert[] = [];

  for (const alert of snapshot) {
    const current = currentAlerts.get(
      `${alert.username}:${alert.type}`
    );

    if (!current) return false;

    if (
      current.severity !== alert.severity ||
      current.data.liveDays !== alert.data.liveDays ||
      current.data.liveHours !== alert.data.liveHours
    ) {
      return false;
    }

    verifiedAlerts.push(current);
  }

  const expected = generateMonitoringMessage({
    agentUserId: agent.userId,
    importId: monitoring.period.importId,
    reportingStart: monitoring.period.reportingStart,
    reportingEnd: monitoring.period.reportingEnd,
    creatorCount: monitoring.creatorCount,
    alerts: verifiedAlerts,
  });

  if (!expected) return false;

  return (
    expected.revision === queued.monitoring_revision &&
    expected.title === queued.title &&
    expected.message === queued.message &&
    expected.href === queued.href &&
    JSON.stringify(
      expected.includedAlerts.map(alert => [
        alert.username,
        alert.type,
        alert.severity,
      ])
    ) === JSON.stringify(
      (queued.monitoring_alert_snapshot as MonitoringAlert[])
        .map(alert => [
          alert.username,
          alert.type,
          alert.severity,
        ])
    )
  );
}
