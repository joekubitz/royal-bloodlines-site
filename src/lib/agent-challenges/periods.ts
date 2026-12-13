import { createAdminClient } from "@/app/supabase/admin";

export function parseReportPeriod(value: unknown) {
  const match = String(value ?? "").trim().match(
    /^(\d{4}-\d{2}-\d{2})\s*~\s*(\d{4}-\d{2}-\d{2})$/
  );

  if (!match) return null;

  const [, start, end] = match;

  for (const date of [start, end]) {
    const parsed = new Date(date + "T00:00:00Z");

    if (
      !Number.isFinite(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== date
    ) return null;
  }

  if (end < start) return null;

  return { start, end };
}

export function previousMonthPeriod(startDate: string) {
  const year = Number(startDate.slice(0, 4));
  const month = Number(startDate.slice(5, 7));

  return {
    start: new Date(
      Date.UTC(year, month - 2, 1)
    ).toISOString().slice(0, 10),

    end: new Date(
      Date.UTC(year, month - 1, 0)
    ).toISOString().slice(0, 10),
  };
}

type ChallengePeriod = {
  start_date: string;
  end_date: string;
};

export function validateChallengePeriods(
  challenge: ChallengePeriod,
  currentPeriod: unknown,
  baselinePeriod: unknown
) {
  const current = parseReportPeriod(currentPeriod);
  const baseline = parseReportPeriod(baselinePeriod);

  const previous = previousMonthPeriod(
    challenge.start_date
  );

  if (
    !current ||
    current.start !== challenge.start_date ||
    current.end > challenge.end_date
  ) {
    throw new Error(
      "The current report must cover the challenge month."
    );
  }

  if (
    !baseline ||
    baseline.start !== previous.start ||
    baseline.end !== previous.end
  ) {
    throw new Error(
      "The baseline must cover the entire previous month."
    );
  }

  return { current, baseline };
}

export async function selectChallengeImports(
  challenge: ChallengePeriod
) {
  const db = createAdminClient();

  const previous = previousMonthPeriod(
    challenge.start_date
  );

  const [currentResult, baselineResult] =
    await Promise.all([
      db
        .from("backstage_imports")
        .select("id,data_period,imported_at")
        .like(
          "data_period",
          challenge.start_date + "%"
        )
        .order("data_period", { ascending: false })
        .order("imported_at", { ascending: false })
        .limit(100),

      db
        .from("backstage_imports")
        .select("id,data_period,imported_at")
        .eq("is_monthly_snapshot", true)
        .eq("snapshot_month", previous.start)
        .order("imported_at", { ascending: false })
        .limit(100),
    ]);

  if (currentResult.error) {
    throw new Error(currentResult.error.message);
  }

  if (baselineResult.error) {
    throw new Error(baselineResult.error.message);
  }

  const current = (currentResult.data ?? [])
    .map((item) => ({
      ...item,
      period: parseReportPeriod(item.data_period),
    }))
    .filter(
      (item) =>
        item.period &&
        item.period.start === challenge.start_date &&
        item.period.end <= challenge.end_date
    )
    .sort(
      (a, b) =>
        b.period!.end.localeCompare(a.period!.end) ||
        b.imported_at.localeCompare(a.imported_at)
    )[0];

  const baseline = (baselineResult.data ?? [])
    .find((item) => {
      const period = parseReportPeriod(
        item.data_period
      );

      return (
        period?.start === previous.start &&
        period?.end === previous.end
      );
    });

  if (!current) {
    throw new Error(
      "No matching Backstage report for this challenge month."
    );
  }

  if (!baseline) {
    throw new Error(
      "No official previous-month snapshot was found."
    );
  }

  return {
    currentImportId: current.id,
    baselineImportId: baseline.id,
  };
}
