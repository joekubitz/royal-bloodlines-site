import { createAdminClient } from "@/app/supabase/admin";
import {
  scoreAgent,
  rankAgents,
  projectedWinners,
  ROYAL_GRIND_RULES,
  type ChallengeCreator,
  type ChallengeRules,
} from "./scoring";

type CreatorRow = {
  creator_id: string;
  username: string;
  manager: string | null;
  diamonds: number | null;
  live_days: number | null;
  live_duration: number | null;
};

const managerKey = (value: string | null) =>
  (value ?? "").trim().toLowerCase();

async function loadImportRows(importId: string) {
  const db = createAdminClient();
  const rows: CreatorRow[] = [];
  const pageSize = 1000;

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await db
      .from("backstage_creator_stats")
      .select(
        "creator_id,username,manager,diamonds,live_days,live_duration"
      )
      .eq("import_id", importId)
      .order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);

    if (error) throw new Error(error.message);

    rows.push(...((data ?? []) as CreatorRow[]));

    if ((data ?? []).length < pageSize) break;
  }

  return rows;
}

export async function getChallengeImports() {
  const db = createAdminClient();

  const { data, error } = await db
    .from("backstage_imports")
    .select(
      "id,data_period,creator_count,imported_at,snapshot_month,is_monthly_snapshot"
    )
    .order("imported_at", { ascending: false })
    .limit(100);

  if (error) throw new Error(error.message);

  return data ?? [];
}

export async function calculateChallengePreview(
  currentImportId: string,
  baselineImportId: string,
  challengeId?: string,
  rules: ChallengeRules = ROYAL_GRIND_RULES
) {
  if (
    !currentImportId ||
    !baselineImportId ||
    currentImportId === baselineImportId
  ) {
    throw new Error(
      "Select separate current and previous-month imports."
    );
  }

  const db = createAdminClient();

  const { data: baseline, error: baselineError } =
    await db
      .from("backstage_imports")
      .select("id,is_monthly_snapshot,snapshot_month,data_period,creator_count")
      .eq("id", baselineImportId)
      .single();

  if (
    baselineError ||
    !baseline ||
    !baseline.is_monthly_snapshot
  ) {
    throw new Error(
      "The baseline must be an official monthly snapshot."
    );
  }

  const { data: current, error: currentError } =
    await db
      .from("backstage_imports")
      .select("id,data_period,imported_at,creator_count")
      .eq("id", currentImportId)
      .single();

  if (currentError || !current) {
    throw new Error("Current import not found.");
  }

  const [currentRows, baselineRows] =
    await Promise.all([
      loadImportRows(currentImportId),
      loadImportRows(baselineImportId),
    ]);

  if (
    !currentRows.length ||
    !baselineRows.length ||
    currentRows.length !== Number(current.creator_count) ||
    baselineRows.length !== Number(baseline.creator_count)
  ) {
    throw new Error(
      "An import is empty or incomplete."
    );
  }

  const oldCreators = new Map<string, CreatorRow>();
  const oldTotals = new Map<string, number>();
  const seenCurrent = new Set<string>();

  for (const row of baselineRows) {
    const id = String(row.creator_id ?? "").trim();

    if (!id || oldCreators.has(id)) {
      throw new Error(
        "Missing or duplicate creator ID in baseline import."
      );
    }

    oldCreators.set(id, row);

    const key = managerKey(row.manager);

    if (key) {
      oldTotals.set(
        key,
        (oldTotals.get(key) ?? 0) +
          Number(row.diamonds ?? 0)
      );
    }
  }

  const recruitOverrides = new Map<string, string>();
  const adjustmentTotals = new Map<string, number>();

  if (challengeId) {
    const recruits = await db
      .from("analytics_challenge_recruits")
      .select(
        "creator_id,manager_key,verification_status"
      )
      .eq("challenge_id", challengeId);

    if (recruits.error) {
      throw new Error(recruits.error.message);
    }

    for (const row of recruits.data ?? []) {
      recruitOverrides.set(
        JSON.stringify([
          row.manager_key,
          row.creator_id
        ]),
        row.verification_status
      );
    }

    const adjustments = await db
      .from("analytics_challenge_adjustments")
      .select("manager_key,points")
      .eq("challenge_id", challengeId);

    if (adjustments.error) {
      throw new Error(adjustments.error.message);
    }

    for (const row of adjustments.data ?? []) {
      adjustmentTotals.set(
        row.manager_key,
        (adjustmentTotals.get(row.manager_key) ?? 0) +
          Number(row.points)
      );
    }
  }

  const teams = new Map<
    string,
    {
      name: string;
      creators: ChallengeCreator[];
    }
  >();

  const recruitmentCandidates = [];

  for (const row of currentRows) {
    const id = String(row.creator_id ?? "").trim();

    if (!id || seenCurrent.has(id)) {
      throw new Error(
        "Missing or duplicate creator ID in current import."
      );
    }

    seenCurrent.add(id);

    const key = managerKey(row.manager);

    if (!key || key === "unassigned") continue;

    const previous = oldCreators.get(id);

    const changedTeam =
      !previous ||
      managerKey(previous.manager) !== key;

    const override = recruitOverrides.get(
      JSON.stringify([key, id])
    );

    const candidate = changedTeam ||
      override === "verified";

    const recruitStatus =
      previous && changedTeam
        ? "excluded"
        : previous
          ? "existing"
          : override ?? "pending";

    if (candidate) {
      recruitmentCandidates.push({
        creatorId: id,
        username: row.username,
        managerKey: key,
        managerName: row.manager?.trim() ?? key,
        previousManager: previous?.manager ?? null,
        reason: !previous
          ? "New to network snapshot"
          : changedTeam
            ? "New to agent team snapshot"
            : "Manually verified",
        status: recruitStatus,
      });
    }

    const isNewRecruit =
      recruitStatus === "verified";

    if (!teams.has(key)) {
      teams.set(key, {
        name: row.manager?.trim() ?? key,
        creators: [],
      });
    }

    teams.get(key)!.creators.push({
      creatorId: id,
      username: row.username,
      diamonds: Math.max(
        0, Number(row.diamonds ?? 0)
      ),
      liveDays: Math.max(
        0, Number(row.live_days ?? 0)
      ),
      liveHours: Math.max(
        0, Number(row.live_duration ?? 0)
      ),
      isNewRecruit,
    });
  }

  const standings = rankAgents(
    [...teams.entries()].map(([key, team]) =>
      scoreAgent(
        team.name,
        team.creators,
        oldTotals.get(key) ?? null,
        adjustmentTotals.get(key) ?? 0,
        rules
      )
    )
  );

  return {
    currentImport: current,
    baselineImport: baseline,
    standings,
    recruitmentCandidates,
    winners: projectedWinners(standings),
    pendingRecruitCount:
      recruitmentCandidates.filter(
        (row) => row.status === "pending"
      ).length,
    calculatedAt: new Date().toISOString(),
  };
}
