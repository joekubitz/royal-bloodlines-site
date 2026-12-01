import "server-only";

import { createHash } from "node:crypto";
import type {
  MonitoringAlert,
  MonitoringAlertType,
} from "./creator-monitoring";

const sections: {
  type: MonitoringAlertType;
  title: string;
}[] = [
  {
    type: "critical_inactivity",
    title: "🚨 Critical Inactivity",
  },
  {
    type: "end_of_month_warning",
    title: "🚨 End-of-Month Warnings",
  },
  {
    type: "low_activity",
    title: "⚠️ Creators Behind Pace",
  },
  {
    type: "inactivity",
    title: "⚠️ Inactive Creators",
  },
  {
    type: "performance_decline",
    title: "📉 Performance Decline",
  },
  {
    type: "close_to_completion",
    title: "🎯 Close to Completion",
  },
  {
    type: "requirements_completed",
    title: "✅ Requirements Completed",
  },
];

export function generateMonitoringMessage({
  agentUserId,
  importId,
  reportingStart,
  reportingEnd,
  creatorCount,
  alerts,
}: {
  agentUserId: string;
  importId: string;
  reportingStart: string;
  reportingEnd: string;
  creatorCount: number;
  alerts: MonitoringAlert[];
}) {
  if (!alerts.length) return null;

  const title = "📊 Daily Creator Monitoring";

  const affectedCreators = new Set(
    alerts.map(alert => alert.username)
  ).size;

  const lines = [
    "Here is your latest creator monitoring update.",
    "",
    `📅 Reporting period: ${reportingStart} to ${reportingEnd}`,
    `👥 Total creators: ${creatorCount}`,
    `🔔 Creators with alerts: ${affectedCreators}`,
    `📋 Total alerts: ${alerts.length}`,
    "",
  ];

  const includedAlerts: MonitoringAlert[] = [];

  const severityRank = {
    critical: 0,
    warning: 1,
    info: 2,
  };

  for (const section of sections) {
    const matching = alerts
      .filter(alert => alert.type === section.type)
      .sort((a, b) =>
        severityRank[a.severity] -
        severityRank[b.severity] ||
        a.username.localeCompare(b.username)
      );

    if (!matching.length) continue;

    lines.push(
      `${section.title} (${matching.length})`,
      ""
    );

    const maximumDisplayed = 10;
    let displayed = 0;

    for (const alert of matching.slice(0, maximumDisplayed)) {
      const data = alert.data;

      const entry = [
        `${alert.severity === "critical" ? "🚨 " : ""}@${alert.username}`,
        `LIVE Days: ${data.liveDays}/${data.requiredDays}`,
        `LIVE Hours: ${data.liveHours.toFixed(1)}/${data.requiredHours}`,
      ];

      if (alert.type === "low_activity") {
        entry.push(
          `Expected pace: ${data.expectedDays} days / ${data.expectedHours} hours`
        );
      }

      if (
        alert.type === "close_to_completion" ||
        alert.type === "end_of_month_warning"
      ) {
        entry.push(
          `Remaining: ${data.remainingDays} days / ${data.remainingHours} hours`
        );
      }

      if (alert.type === "end_of_month_warning") {
        entry.push(
          `Calendar days remaining as of report: ${data.daysRemainingInMonth}`
        );
      }

      entry.push("");

      if (
        Buffer.byteLength(
          [...lines, ...entry].join("\n"),
          "utf8"
        ) > 10000
      ) {
        break;
      }

      lines.push(...entry);
      includedAlerts.push(alert);
      displayed++;
    }

    if (matching.length > displayed) {
      lines.push(
        `+ ${matching.length - displayed} additional alerts. Review your dashboard.`,
        ""
      );
    }
  }

  lines.push(
    "This report is based on imported Backstage analytics, not real-time TikTok activity.",
    "",
    "Open Royals Bloodline to review your full creator analytics."
  );

  const message = lines.join("\n").trim();
  const href = "/portal";

  if (
    Buffer.byteLength(
      title + "\n\n" + message + "\n" + href,
      "utf8"
    ) > 12000
  ) {
    throw new Error("Monitoring message exceeds size limit.");
  }

  const revision = createHash("sha256")
    .update(JSON.stringify([
      agentUserId,
      importId,
      title,
      message,
      href,
      includedAlerts.map(alert => [
        alert.username,
        alert.type,
      ]),
    ]))
    .digest("hex");

  return {
    title,
    message,
    href,
    revision,
    alertCount: alerts.length,
    displayedAlertCount: includedAlerts.length,
    includedAlerts,
  };
}
