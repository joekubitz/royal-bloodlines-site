import "server-only";

import { createAdminClient } from "@/app/supabase/admin";
import type { MonitoringAlert } from "./creator-monitoring";
import type { loadAgentMonitoringData } from "./monitoring-data";

type MonitoringData = NonNullable<
  Awaited<ReturnType<typeof loadAgentMonitoringData>>
>;

export async function syncMonitoringAlertHistory(
  monitoring: MonitoringData,
  config: Record<string, unknown>
) {
  const db = createAdminClient();

  const now = new Date();
  const timestamp = now.toISOString();

  const cooldownHours = Number(
    config.alert_cooldown_hours ?? 72
  );

  if (
    !Number.isFinite(cooldownHours) ||
    cooldownHours < 1
  ) {
    throw new Error("Invalid monitoring cooldown.");
  }

  const { data: existing, error: historyError } =
    await db
      .from("lark_creator_monitoring_alerts")
      .select("*")
      .eq("agent_user_id", monitoring.agentUserId)
      .eq(
        "reporting_month",
        monitoring.period.reportingMonth
      )
      .limit(1000);

  if (historyError) throw historyError;

  if ((existing?.length ?? 0) >= 1000) {
    throw new Error("Monitoring history requires pagination.");
  }

  const key = (
    username: string,
    type: string
  ) => `${username}:${type}`;

  const previous = new Map(
    (existing ?? []).map(row => [
      key(row.creator_username, row.alert_type),
      row,
    ])
  );

  const currentKeys = new Set(
    monitoring.alerts.map(alert =>
      key(alert.username, alert.type)
    )
  );

  const eligibleAlerts: MonitoringAlert[] = [];

  const rows = monitoring.alerts.map(alert => {
    const old = previous.get(
      key(alert.username, alert.type)
    );

    const milestone =
      alert.type === "requirements_completed" ||
      alert.type === "close_to_completion";

    const lastNotified = old?.last_notified_at
      ? new Date(old.last_notified_at).getTime()
      : null;

    const cooldownExpired =
      lastNotified === null ||
      now.getTime() - lastNotified >=
        cooldownHours * 60 * 60 * 1000;

    const escalated =
      old?.severity !== "critical" &&
      alert.severity === "critical";

    const eligible =
      lastNotified === null ||
      (
        !milestone &&
        (
          cooldownExpired ||
          escalated
        )
      );

    if (eligible) {
      eligibleAlerts.push(alert);
    }

    return {
      agent_user_id: monitoring.agentUserId,
      backstage_manager: monitoring.manager,
      creator_username: alert.username,
      reporting_month:
        monitoring.period.reportingMonth,
      alert_type: alert.type,
      severity: alert.severity,
      import_id: monitoring.period.importId,
      alert_data: alert.data,
      first_detected_at:
        old?.first_detected_at ?? timestamp,
      last_detected_at: timestamp,
      resolved_at: null,
      active: true,
    };
  });

  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await db
      .from("lark_creator_monitoring_alerts")
      .upsert(rows.slice(i, i + 200), {
        onConflict:
          "agent_user_id,creator_username,reporting_month,alert_type",
      });

    if (error) throw error;
  }

  const validCreators = new Set(
    monitoring.creators
      .filter(creator =>
        creator.live_days !== null &&
        creator.live_duration !== null &&
        Number.isFinite(Number(creator.live_days)) &&
        Number.isFinite(Number(creator.live_duration)) &&
        Number(creator.live_days) >= 0 &&
        Number(creator.live_duration) >= 0
      )
      .map(creator => creator.username)
  );

  const resolvedIds = (existing ?? [])
    .filter(row =>
      row.active &&
      validCreators.has(row.creator_username) &&
      row.backstage_manager === monitoring.manager &&
      !currentKeys.has(
        key(row.creator_username, row.alert_type)
      )
    )
    .map(row => row.id);

  for (
    let i = 0;
    i < resolvedIds.length;
    i += 200
  ) {
    const { error } = await db
      .from("lark_creator_monitoring_alerts")
      .update({
        active: false,
        resolved_at: timestamp,
      })
      .in("id", resolvedIds.slice(i, i + 200));

    if (error) throw error;
  }

  return {
    detected: monitoring.alerts.length,
    eligible: eligibleAlerts.length,
    resolved: resolvedIds.length,
    eligibleAlerts,
  };
}
