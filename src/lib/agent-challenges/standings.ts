import { createAdminClient } from "@/app/supabase/admin";
import { calculateChallengePreview } from "./backstage";

type Preview = Awaited<
  ReturnType<typeof calculateChallengePreview>
>;

export async function saveChallengeStandings(
  challengeId: string,
  preview: Preview
) {
  const db = createAdminClient();

  const { data: challenge, error: challengeError } =
    await db
      .from("analytics_challenges")
      .select("id,status")
      .eq("id", challengeId)
      .single();

  if (
    challengeError ||
    !challenge ||
    challenge.status !== "active"
  ) {
    throw new Error(
      "Only active challenge standings can be updated."
    );
  }

  const rows = preview.standings.map((agent) => ({
    challenge_id: challengeId,
    manager_key: agent.manager_key,
    manager_name: agent.manager_name,
    team_diamonds: agent.team_diamonds,
    previous_month_diamonds:
      agent.previous_month_diamonds,
    diamond_growth: agent.diamond_growth,
    creator_count: agent.creator_count,
    qualified_recruits: agent.qualified_recruits,
    recruit_50k: agent.recruit_50k,
    recruit_100k: agent.recruit_100k,
    live_15_50: agent.live_15_50,
    live_23_80: agent.live_23_80,
    calculated_points: agent.calculated_points,
    adjustment_points: agent.adjustment_points,
    total_points: agent.total_points,
    qualified: agent.qualified,
    ranking: agent.ranking,
    points_breakdown: agent.points_breakdown,
    creator_breakdown: agent.creator_breakdown,
    source_import_id: preview.currentImport.id,
    calculated_at: preview.calculatedAt,
  }));

  if (!rows.length) {
    throw new Error("No standings to save.");
  }

  const { error } = await db.rpc(
    "replace_analytics_challenge_standings",
    {
      p_challenge_id: challengeId,
      p_rows: rows,
    }
  );

  if (error) throw new Error(error.message);

  return rows.length;
}
