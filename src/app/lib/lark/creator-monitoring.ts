import "server-only";

export type MonitoringAlertType =
  | "low_activity"
  | "inactivity"
  | "critical_inactivity"
  | "close_to_completion"
  | "requirements_completed"
  | "performance_decline"
  | "end_of_month_warning";

export type MonitoringCreator = {
  username: string;
  manager: string;
  live_days: number | null;
  live_duration: number | null;
  diamonds: number | null;
  days_since_joining: number | null;
  last_live: string | null;
  last_month_diamonds: number | null;
};

export type MonitoringAlert = {
  username: string;
  type: MonitoringAlertType;
  severity: "info" | "warning" | "critical";
  data: {
    liveDays: number;
    liveHours: number;
    requiredDays: number;
    requiredHours: number;
    remainingDays: number;
    remainingHours: number;
    expectedDays: number;
    expectedHours: number;
    diamonds: number | null;
    daysRemainingInMonth: number;
    reportingEnd: string;
  };
};

export function classifyMonitoringCreator(
  creator: MonitoringCreator,
  config: Record<string, unknown>,
  period: {
    reportingEnd: string;
    elapsedDays: number;
    daysInMonth: number;
  }
): MonitoringAlert[] {
  if (
    creator.live_days == null ||
    creator.live_duration == null
  ) {
    return [];
  }

  const liveDays = Number(creator.live_days);
  const liveHours = Number(creator.live_duration);

  if (
    !Number.isFinite(liveDays) ||
    !Number.isFinite(liveHours) ||
    liveDays < 0 ||
    liveHours < 0
  ) {
    return [];
  }

  const requiredDays = Number(
    config.required_live_days ?? 12
  );

  const requiredHours = Number(
    config.required_live_hours ?? 25
  );

  const closeDays = Number(
    config.close_live_days ?? 10
  );

  const closeHours = Number(
    config.close_live_hours ?? 20
  );

  const graceDays = Number(
    config.new_creator_grace_days ?? 7
  );

  const minimumReportingDays = Number(
    config.minimum_reporting_days ?? 7
  );

  const endOfMonthDays = Number(
    config.end_of_month_warning_days ?? 7
  );

  if (
    !Number.isFinite(period.elapsedDays) ||
    !Number.isFinite(period.daysInMonth) ||
    period.elapsedDays < 1 ||
    period.daysInMonth < period.elapsedDays ||
    !Number.isFinite(requiredDays) ||
    !Number.isFinite(requiredHours) ||
    requiredDays <= 0 ||
    requiredHours <= 0
  ) {
    return [];
  }

  const completed =
    liveDays >= requiredDays &&
    liveHours >= requiredHours;

  const close =
    !completed &&
    liveDays >= closeDays &&
    liveHours >= closeHours;

  const daysRemainingInMonth = Math.max(
    0,
    period.daysInMonth - period.elapsedDays
  );

  const progress = Math.min(
    1,
    period.elapsedDays / period.daysInMonth
  );

  const expectedDays = Math.floor(
    requiredDays * progress
  );

  const expectedHours =
    Math.round(requiredHours * progress * 10) / 10;

  const data = {
    liveDays,
    liveHours: Math.round(liveHours * 100) / 100,
    requiredDays,
    requiredHours,
    remainingDays: Math.max(
      0,
      requiredDays - liveDays
    ),
    remainingHours: Math.round(
      Math.max(0, requiredHours - liveHours) * 100
    ) / 100,
    expectedDays,
    expectedHours,
    diamonds: creator.diamonds,
    daysRemainingInMonth,
    reportingEnd: period.reportingEnd,
  };

  const alerts: MonitoringAlert[] = [];

  function add(
    type: MonitoringAlertType,
    severity: MonitoringAlert["severity"]
  ) {
    alerts.push({
      username: creator.username,
      type,
      severity,
      data,
    });
  }

  if (completed) {
    if (config.requirements_completed_alerts === true) {
      add("requirements_completed", "info");
    }

    return alerts;
  }

  if (
    close &&
    config.close_to_completion_alerts === true
  ) {
    add("close_to_completion", "info");
  }

  const inGracePeriod =
    creator.days_since_joining == null ||
    creator.days_since_joining < graceDays;

  if (
    inGracePeriod ||
    period.elapsedDays < minimumReportingDays
  ) {
    return alerts;
  }

  if (
    config.end_of_month_warnings === true &&
    daysRemainingInMonth <= endOfMonthDays
  ) {
    const impossibleDays =
      data.remainingDays > daysRemainingInMonth;

    add(
      "end_of_month_warning",
      impossibleDays ? "critical" : "warning"
    );

  } else if (
    config.low_activity_alerts === true &&
    !close &&
    (
      liveDays < expectedDays ||
      liveHours < expectedHours
    )
  ) {
    add("low_activity", "warning");
  }

  return alerts;
}
