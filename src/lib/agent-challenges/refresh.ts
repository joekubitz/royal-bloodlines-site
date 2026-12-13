import "server-only";

import { createAdminClient } from "@/app/supabase/admin";
import { calculateChallengePreview } from "./backstage";
import {
  parseReportPeriod,
  previousMonthPeriod,
  selectChallengeImports,
  validateChallengePeriods,
} from "./periods";
import { resolveChallengeRules } from "./rules";
import { saveChallengeStandings } from "./standings";

export async function refreshChallengesAfterImport(
  importId: string,
  dataPeriod: unknown
) {
  const period = parseReportPeriod(dataPeriod);

  if (!period) {
    return {
      refreshed: 0,
      failed: 0,
      skipped: true,
    };
  }

  const db = createAdminClient();

  const { data: challenges, error } = await db
    .from("analytics_challenges")
    .select("*")
    .eq("status", "active")
    .limit(100);

  if (error) throw new Error(error.message);

  let refreshed = 0;
  let failed = 0;

  for (const challenge of challenges ?? []) {
    const previous = previousMonthPeriod(
      challenge.start_date
    );

    const relevant =
      period.start === challenge.start_date ||
      period.start === previous.start;

    if (!relevant) continue;

    try {
      const imports =
        await selectChallengeImports(challenge);

      const preview =
        await calculateChallengePreview(
          imports.currentImportId,
          imports.baselineImportId,
          challenge.id,
          resolveChallengeRules(
            challenge.scoring_rules,
            Number(challenge.minimum_recruits),
            Number(challenge.minimum_diamonds)
          )
        );

      validateChallengePeriods(
        challenge,
        preview.currentImport.data_period,
        preview.baselineImport.data_period
      );

      await saveChallengeStandings(
        challenge.id,
        preview
      );

      refreshed++;

      console.log(
        "Challenge standings refreshed:",
        challenge.name,
        importId,
        preview.currentImport.data_period
      );
    } catch (err) {
      failed++;

      console.error(
        "Challenge refresh failed:",
        challenge.id,
        err
      );
    }
  }

  return {
    refreshed,
    failed,
    skipped: false,
  };
}
