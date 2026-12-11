const DAY_MS = 86400000;

function parseDate(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;

  const timestamp = Date.parse(`${value}T00:00:00Z`);

  if (!Number.isFinite(timestamp)) return null;

  return new Date(timestamp).toISOString().slice(0, 10) === value
    ? timestamp
    : null;
}

export function getReportingPeriod(
  period: string,
  today: string
) {
  const match = period.trim().match(
    /^(\d{4}-\d{2}-\d{2})\s*~\s*(\d{4}-\d{2}-\d{2})$/
  );

  if (!match) return null;

  const [, start, end] = match;

  const startTime = parseDate(start);
  const endTime = parseDate(end);
  const todayTime = parseDate(today);

  if (
    startTime === null ||
    endTime === null ||
    todayTime === null ||
    endTime < startTime ||
    endTime > todayTime ||
    !start.endsWith("-01") ||
    start.slice(0, 7) !== end.slice(0, 7)
  ) return null;

  const date = new Date(startTime);

  const monthDays = new Date(Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    0
  )).getUTCDate();

  const elapsedDays = Math.round(
    (endTime - startTime) / DAY_MS
  ) + 1;

  const remainingDays = monthDays - elapsedDays;

  const dataAgeDays = Math.round(
    (todayTime - endTime) / DAY_MS
  );

  const isCurrentMonth =
    start.slice(0, 7) === today.slice(0, 7);

  return {
    start,
    end,
    monthDays,
    elapsedDays,
    remainingDays,
    dataAgeDays,
    isCurrentMonth,
    isComplete: remainingDays === 0,
    isStale: dataAgeDays > 3,
    canForecast:
      isCurrentMonth &&
      elapsedDays >= 7 &&
      remainingDays > 0 &&
      dataAgeDays <= 3,
  };
}
