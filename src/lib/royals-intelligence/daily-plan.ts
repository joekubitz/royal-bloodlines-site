import { calculateForecast } from "./forecast";

type Forecast = NonNullable<
  ReturnType<typeof calculateForecast>
>;

export function buildDailyPlan(forecast: Forecast) {
  const { reporting, compliance } = forecast;

  if (
    !reporting.isCurrentMonth ||
    reporting.isStale ||
    reporting.isComplete
  ) return null;

  const days = compliance.remainingDays;
  const hours = compliance.remainingHours;
  const remaining = reporting.remainingDays;

  if (days === null || hours === null || remaining <= 0) {
    return null;
  }

  const suggestedSessions = Math.min(
    remaining,
    Math.max(days, hours > 0 ? Math.ceil(hours / 2) : 0)
  );

  return {
    remainingLiveDays: days,
    remainingLiveHours: hours,
    remainingReportingDays: remaining,
    suggestedSessions,
    suggestedHoursPerSession:
      suggestedSessions > 0
        ? Math.ceil(hours / suggestedSessions * 10) / 10
        : 0,
    requirementsAchieved: compliance.completed === true,
    dayGoalFeasible: days <= remaining,
  };
}
