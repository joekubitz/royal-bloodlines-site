import "server-only";

import { createAdminClient } from "@/app/supabase/admin";
import { calculateChallengePreview } from "./backstage";
import { resolveChallengeRules } from "./rules";
import { decodePrizes } from "./prizes";
import {
  selectChallengeImports,
  validateChallengePeriods,
} from "./periods";

export async function finalizeChallenge(
  challengeId: string,
  adminId: string
) {
  const db = createAdminClient();
  const calculationStartedAt = new Date().toISOString();

  const { data: challenge, error } = await db
    .from("analytics_challenges")
    .select("*")
    .eq("id", challengeId)
    .single();

  if (
    error ||
    !challenge ||
    challenge.status !== "active"
  ) {
    throw new Error("Select an active challenge.");
  }

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  if (today <= challenge.end_date) {
    throw new Error(
      "The competition month has not ended."
    );
  }

  const imports =
    await selectChallengeImports(challenge);

  const preview =
    await calculateChallengePreview(
      imports.currentImportId,
      imports.baselineImportId,
      challengeId,
      resolveChallengeRules(
        challenge.scoring_rules,
        Number(challenge.minimum_recruits),
        Number(challenge.minimum_diamonds)
      )
    );

  const periods = validateChallengePeriods(
    challenge,
    preview.currentImport.data_period,
    preview.baselineImport.data_period
  );

  if (periods.current.end !== challenge.end_date) {
    throw new Error(
      "A complete final monthly report is required."
    );
  }

  const official = await db
    .from("backstage_imports")
    .select("is_monthly_snapshot,snapshot_month")
    .eq("id", imports.currentImportId)
    .single();

  if (
    official.error ||
    !official.data?.is_monthly_snapshot ||
    official.data.snapshot_month !== challenge.start_date
  ) {
    throw new Error(
      "The final report must be an official monthly snapshot."
    );
  }

  if (preview.pendingRecruitCount > 0) {
    throw new Error(
      "Review all pending recruitment candidates first."
    );
  }

  if (preview.winners.missingBaseline) {
    throw new Error(
      "Resolve missing diamond growth baselines first."
    );
  }

  if (preview.winners.requiresTieReview) {
    throw new Error(
      "Resolve tied prize positions before finalizing."
    );
  }

  const prizes = decodePrizes(challenge.prizes);
  const awards = [];

  for (const item of [
    {
      key: "first",
      name: "First Place",
      agent: preview.winners.first,
      amount: prizes.first,
    },
    {
      key: "second",
      name: "Second Place",
      agent: preview.winners.second,
      amount: prizes.second,
    },
    {
      key: "third",
      name: "Third Place",
      agent: preview.winners.third,
      amount: prizes.third,
    },
    {
      key: "growth",
      name: "Diamond Growth Bonus",
      agent: preview.winners.growthWinner,
      amount: prizes.growth,
    },
  ]) {
    if (!item.agent || item.amount <= 0) continue;

    awards.push({
      award_key: item.key,
      award_name: item.name,
      manager_key: item.agent.manager_key,
      recipient_name: item.agent.manager_name,
      recipient_type: "agent",
      reward_type: "cash",
      cash_amount: item.amount,
      gift_name: null,
    });
  }

  if (prizes.creatorGift && preview.winners.first) {
    for (const creator of preview.winners.topCreators) {
      awards.push({
        award_key: "creator:" + creator.creatorId,
        award_name: "Top Creator Award",
        manager_key: preview.winners.first.manager_key,
        recipient_name: creator.username,
        recipient_type: "creator",
        reward_type: "gift",
        cash_amount: null,
        gift_name: prizes.creatorGift,
      });
    }
  }

  const { data, error: finalizeError } =
    await db.rpc("lock_analytics_challenge", {
      p_challenge_id: challengeId,
      p_admin_id: adminId,
      p_results: preview,
      p_current_import_id:
        imports.currentImportId,
      p_baseline_import_id:
        imports.baselineImportId,
      p_awards: awards,
      p_expected_updated_at: challenge.updated_at,
      p_calculation_started_at: calculationStartedAt,
    });

  if (finalizeError) {
    throw new Error(finalizeError.message);
  }

  return {
    success: true,
    awardsCreated: data,
  };
}
