import { getReportingPeriod } from "./period";

type PerformanceInput = {
  diamonds: number | null;
  liveDays: number | null;
  liveHours: number | null;
};

export function calculateForecast(
  input: PerformanceInput,
  period: string,
  today: string
) {
  const reporting = getReportingPeriod(period, today);

  if (!reporting) return null;

  const valid = (value: number | null): value is number =>
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0;

  const diamonds = valid(input.diamonds)
    ? input.diamonds : null;

  const days = valid(input.liveDays) &&
    input.liveDays <= reporting.elapsedDays
    ? input.liveDays : null;

  const hours = valid(input.liveHours) &&
    input.liveHours <= reporting.elapsedDays * 24
    ? input.liveHours : null;

  const multiplier =
    reporting.monthDays / reporting.elapsedDays;

  const enabled = reporting.canForecast;

  return {
    reporting,

    projectedDiamonds:
      enabled && diamonds !== null
        ? Math.round(diamonds * multiplier)
        : null,

    projectedLiveDays:
      enabled && days !== null
        ? Math.min(
            reporting.monthDays,
            Math.round(days * multiplier)
          )
        : null,

    projectedLiveHours:
      enabled && hours !== null
        ? Math.round(hours * multiplier * 10) / 10
        : null,

    compliance: {
      requiredDays: 12,
      requiredHours: 25,

      remainingDays:
        days !== null
          ? Math.max(0, 12 - days)
          : null,

      remainingHours:
        hours !== null
          ? Math.max(0, 25 - hours)
          : null,

      completed:
        days !== null && hours !== null
          ? days >= 12 && hours >= 25
          : null,
    },
  };
}
