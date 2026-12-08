import { calculateForecast } from "./forecast";

type Input = Parameters<typeof calculateForecast>[0];

type Recommendation = {
  id: string;
  title: string;
  message: string;
  severity: "info" | "success" | "warning";
};

export function generateRecommendations(
  input: Input,
  period: string,
  today: string
) {
  const forecast = calculateForecast(input, period, today);

  if (!forecast) return null;

  const recommendations: Recommendation[] = [];
  const { reporting, compliance } = forecast;

  if (!reporting.isCurrentMonth || reporting.isStale) {
    recommendations.push({
      id: "data-refresh",
      title: "Analytics update needed",
      message: `Your available analytics cover through ${reporting.end}. Current performance cannot yet be assessed.`,
      severity: "info",
    });

    return { forecast, recommendations };
  }

  if (compliance.completed === true) {
    recommendations.push({
      id: "requirements-complete",
      title: "Monthly requirements achieved",
      message: "You have completed your monthly LIVE day and hour requirements.",
      severity: "success",
    });
  }

  if (compliance.remainingDays !== null &&
      compliance.remainingDays > 0) {
    recommendations.push({
      id: "remaining-live-days",
      title: "Build your LIVE routine",
      message: `As of your latest report, you need ${compliance.remainingDays} more qualifying LIVE days this month.`,
      severity: "info",
    });
  }

  if (compliance.remainingHours !== null &&
      compliance.remainingHours > 0) {
    recommendations.push({
      id: "remaining-live-hours",
      title: "Work toward your LIVE hour goal",
      message: `You have approximately ${compliance.remainingHours.toFixed(1)} LIVE hours remaining toward your monthly requirement, based on your latest report.`,
      severity: "info",
    });
  }

  if (reporting.canForecast) {
    if (
      forecast.projectedLiveDays !== null &&
      forecast.projectedLiveDays < 12 &&
      compliance.remainingDays !== null &&
      compliance.remainingDays > 0
    ) {
      recommendations.push({
        id: "live-days-pace",
        title: "Increase LIVE consistency",
        message: `You need ${compliance.remainingDays} more qualifying LIVE days. Consider adding more LIVE sessions to your schedule.`,
        severity: "warning",
      });
    }

    if (
      forecast.projectedLiveHours !== null &&
      forecast.projectedLiveHours < 25 &&
      compliance.remainingHours !== null &&
      compliance.remainingHours > 0
    ) {
      recommendations.push({
        id: "live-hours-pace",
        title: "Increase LIVE duration",
        message: `You need approximately ${compliance.remainingHours.toFixed(1)} more LIVE hours to reach your monthly requirement.`,
        severity: "warning",
      });
    }
  }

  if (!reporting.canForecast && !reporting.isComplete) {
    recommendations.push({
      id: "collecting-data",
      title: "Building your performance insights",
      message: "More reporting data is needed before reliable monthly pace estimates can be displayed.",
      severity: "info",
    });
  }

  return { forecast, recommendations };
}
