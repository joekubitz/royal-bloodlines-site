import "server-only";
import { createAdminClient } from "@/app/supabase/admin";

export async function generateAgentPerformanceReport(
  userId: string
) {
  const db = createAdminClient();

  const { data: settings, error: settingsError } =
    await db
      .from("lark_integration_settings")
      .select("configuration")
      .eq("feature_key", "agent_performance_reports")
      .single();

  if (settingsError) throw settingsError;

  const config = settings?.configuration ?? {};

  const includeDiamonds =
    config.include_diamonds !== false;

  const includeCompliance =
    config.include_compliance !== false;

  const includeBattles =
    config.include_battles !== false;

  const includeGoals =
    config.include_goals !== false;

  const includePreviousMonth =
    config.include_previous_month !== false;

  const includeDashboardLink =
    config.include_dashboard_link !== false;


  // Verify active agent access.
  const { data: role, error: roleError } = await db
    .from("user_roles")
    .select("role, status")
    .eq("user_id", userId)
    .maybeSingle();

  if (roleError) throw roleError;

  if (
    role?.role !== "agent" ||
    role?.status !== "active"
  ) {
    throw new Error("Active agent access required.");
  }

  const { data: access, error: accessError } = await db
    .from("analytics_agent_access")
    .select("backstage_manager, status")
    .eq("user_id", userId)
    .maybeSingle();

  if (accessError) throw accessError;

  if (
    access?.status !== "active" ||
    !access.backstage_manager
  ) {
    throw new Error("Agent analytics are not connected.");
  }

  const manager = access.backstage_manager;

  // Load the latest regular Backstage import.
  const { data: latestImport, error: importError } =
    await db
      .from("backstage_imports")
      .select("id, data_period, imported_at")
      .eq("is_monthly_snapshot", false)
      .not("data_period", "is", null)
      .order("imported_at", {
        ascending: false,
        nullsFirst: false,
      })
      .limit(1)
      .maybeSingle();

  if (importError) throw importError;

  if (!latestImport?.data_period) {
    throw new Error("No Backstage import available.");
  }

  const periodMatch = latestImport.data_period.match(
    /^(\d{4}-\d{2}-\d{2})\s*~\s*(\d{4}-\d{2}-\d{2})$/
  );

  if (!periodMatch) {
    throw new Error("Invalid Backstage reporting period.");
  }

  const periodStart = periodMatch[1];
  const periodEnd = periodMatch[2];

  if (
    periodStart.slice(0, 7) !== periodEnd.slice(0, 7) ||
    periodStart > periodEnd
  ) {
    throw new Error("Reporting period is not a single month.");
  }

  const goalMonth = periodStart.slice(0, 7) + "-01";

  // Load only this agent's direct team from one import.
  const creatorMap = new Map<string, {
    username: string;
    diamonds: number | null;
    live_days: number | null;
    live_duration: number | null;
    matches: number | null;
    diamonds_from_matches: number | null;
    last_month_diamonds: number | null;
  }>();

  const pageSize = 500;

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await db
      .from("backstage_creator_stats")
      .select(`
        id,
        username,
        diamonds,
        live_days,
        live_duration,
        matches,
        diamonds_from_matches,
        last_month_diamonds
      `)
      .eq("import_id", latestImport.id)
      .eq("manager", manager)
      .order("imported_at", {
        ascending: false,
        nullsFirst: false,
      })
      .order("id")
      .range(offset, offset + pageSize - 1);

    if (error) throw error;

    for (const row of data ?? []) {
      const key = row.username
        .trim()
        .toLowerCase()
        .replace(/^@/, "");

      if (key && !creatorMap.has(key)) {
        creatorMap.set(key, row);
      }
    }

    if (!data || data.length < pageSize) break;
  }

  const creators = Array.from(creatorMap.values());

  if (!creators.length) {
    throw new Error(
      "No creators found for this agent in the latest import."
    );
  }

  const totals = {
    creators: creators.length,
    diamonds: 0,
    requirementsMet: 0,
    closeToCompletion: 0,
    needsAttention: 0,
    unknownCompliance: 0,
    matches: 0,
    matchDiamonds: 0,
    lastMonthDiamonds: 0,
  };

  for (const creator of creators) {
    totals.diamonds += Number(creator.diamonds ?? 0);
    totals.matches += Number(creator.matches ?? 0);
    totals.matchDiamonds += Number(
      creator.diamonds_from_matches ?? 0
    );
    totals.lastMonthDiamonds += Number(
      creator.last_month_diamonds ?? 0
    );

    if (
      creator.live_days === null ||
      creator.live_duration === null
    ) {
      totals.unknownCompliance++;
      continue;
    }

    const days = Number(creator.live_days);
    const hours = Number(creator.live_duration);

    if (days >= 12 && hours >= 25) {
      totals.requirementsMet++;
    } else if (days >= 10 && hours >= 20) {
      totals.closeToCompletion++;
    } else {
      totals.needsAttention++;
    }
  }

  // Load this manager's monthly diamond goal.
  const { data: goal, error: goalError } = await db
    .from("analytics_diamond_goals")
    .select("diamond_goal")
    .eq("goal_type", "manager")
    .eq("backstage_manager", manager)
    .eq("goal_month", goalMonth)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (goalError) throw goalError;

  const diamondGoal = goal
    ? Number(goal.diamond_goal)
    : null;

  const goalProgress =
    diamondGoal !== null && diamondGoal > 0
      ? Math.round(
          (totals.diamonds / diamondGoal) * 100
        )
      : null;

  const complianceRate = Math.round(
    (totals.requirementsMet / totals.creators) * 100
  );

  const format = (value: number) =>
    value.toLocaleString("en-US");

  const importedDate = latestImport.imported_at
    ? new Date(latestImport.imported_at).toLocaleString(
        "en-US",
        { timeZone: "America/Chicago" }
      ) + " CT"
    : "Unknown";

  const sections: string[] = [
    `Team: ${manager}`,
    `Reporting period: ${latestImport.data_period}`,
    `Backstage updated: ${importedDate}`,
  ];

  if (includeDiamonds || includePreviousMonth) {
    sections.push("", "💎 DIAMOND PERFORMANCE");

    if (includeDiamonds) {
      sections.push(
        `Diamonds: ${format(totals.diamonds)}`
      );
    }

    if (includePreviousMonth) {
      sections.push(
        `Last month: ${format(totals.lastMonthDiamonds)}`
      );
    }
  }

  if (includeCompliance) {
    sections.push(
      "",
      "📊 CREATOR COMPLIANCE",
      `Total creators: ${totals.creators}`,
      `Requirements met: ${totals.requirementsMet}`,
      `Close to completion: ${totals.closeToCompletion}`,
      `Needs attention: ${totals.needsAttention}`,
      `Unknown compliance: ${totals.unknownCompliance}`,
      `Completion rate: ${complianceRate}%`,
      "",
      "Requirements: 12 LIVE days and 25 LIVE hours."
    );
  }

  if (includeBattles) {
    sections.push(
      "",
      "⚔️ BATTLE PERFORMANCE",
      `Battles: ${format(totals.matches)}`,
      `Battle diamonds: ${format(totals.matchDiamonds)}`
    );
  }

  if (includeGoals) {
    sections.push(
      "",
      "🎯 MONTHLY GOAL",
      diamondGoal !== null
        ? `Goal: ${format(diamondGoal)} diamonds`
        : "No monthly goal configured."
    );

    if (goalProgress !== null) {
      sections.push(
        `Goal progress: ${goalProgress}%`
      );
    }
  }

  sections.push(
    "",
    "Report reflects the latest available Backstage import."
  );

  const message = sections.join("\n");

  return {
    userId,
    manager,
    importId: latestImport.id,
    reportingPeriod: latestImport.data_period,
    importedAt: latestImport.imported_at,
    totals,
    diamondGoal,
    goalProgress,
    complianceRate,
    title: "👑 Royals Bloodline Agent Performance Report",
    message,
    href: includeDashboardLink
      ? "/bloodline-arena/agent"
      : null,
  };
}
