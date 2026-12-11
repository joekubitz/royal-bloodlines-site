import { buildDailyPlan } from "./daily-plan";
import { generateRecommendations } from "./recommendations";

type AnalyticsRow = {
  diamonds?: unknown;
  live_days?: unknown;
  live_duration?: unknown;
};

function numeric(value: unknown): number | null {
  if (
    typeof value !== "number" &&
    typeof value !== "string"
  ) return null;

  if (typeof value === "string" && !value.trim()) {
    return null;
  }

  const result = Number(value);

  return Number.isFinite(result) && result >= 0
    ? result
    : null;
}

export function intelligenceToday(): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const get = (type: string) =>
    parts.find(part => part.type === type)?.value ?? "";

  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function buildCreatorIntelligence(
  row: AnalyticsRow,
  period: string | null,
  liveHours: number | null = numeric(row.live_duration),
  today = intelligenceToday()
) {
  if (!period) return null;

  const result = generateRecommendations({
    diamonds: numeric(row.diamonds),
    liveDays: numeric(row.live_days),
    liveHours,
  }, period, today);

  if (!result) return null;

  return {
    ...result,
    dailyPlan: buildDailyPlan(result.forecast),
  };
}
