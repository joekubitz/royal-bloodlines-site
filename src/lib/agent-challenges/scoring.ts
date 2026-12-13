export const ROYAL_GRIND_RULES = {
  teamDiamondStep: 1000000,
  teamDiamondPoints: 10,
  growthStep: 50000,
  growthPoints: 10,
  recruitPoints: 10,
  recruitLowerThreshold: 50000,
  recruitLowerPoints: 20,
  recruitUpperThreshold: 100000,
  recruitUpperPoints: 30,
  liveLowerDays: 15,
  liveLowerHours: 50,
  liveLowerPoints: 5,
  liveUpperDays: 23,
  liveUpperHours: 80,
  liveUpperPoints: 10,
  minimumRecruits: 5,
  minimumDiamonds: 250000,
};

export type ChallengeRules = typeof ROYAL_GRIND_RULES;

export type ChallengeCreator = {
  creatorId: string;
  username: string;
  diamonds: number;
  liveDays: number;
  liveHours: number;
  isNewRecruit: boolean;
};

export function scoreAgent(
  managerName: string,
  creators: ChallengeCreator[],
  previousMonthDiamonds: number | null,
  adjustmentPoints = 0,
  rules: ChallengeRules = ROYAL_GRIND_RULES
) {
  const uniqueCreators = [
    ...new Map(
      creators.map((creator) => [
        creator.creatorId,
        creator
      ])
    ).values()
  ];

  const teamDiamonds = uniqueCreators.reduce(
    (sum, creator) =>
      sum + Math.max(0, creator.diamonds),
    0
  );

  const diamondGrowth =
    previousMonthDiamonds === null
      ? null
      : teamDiamonds - previousMonthDiamonds;

  const teamPoints =
    Math.floor(teamDiamonds / rules.teamDiamondStep) *
    rules.teamDiamondPoints;

  const growthPoints =
    Math.floor(
      Math.max(0, diamondGrowth ?? 0) /
      rules.growthStep
    ) * rules.growthPoints;

  const creatorBreakdown = uniqueCreators.map(
    (creator) => {
      const recruitmentPoints = creator.isNewRecruit
        ? rules.recruitPoints
        : 0;

      const diamondMilestonePoints =
        !creator.isNewRecruit
          ? 0
          : creator.diamonds >= rules.recruitUpperThreshold
            ? rules.recruitUpperPoints
            : creator.diamonds >= rules.recruitLowerThreshold
              ? rules.recruitLowerPoints
              : 0;

      const liveMilestonePoints =
        creator.liveDays >= rules.liveUpperDays &&
        creator.liveHours >= rules.liveUpperHours
          ? rules.liveUpperPoints
          : creator.liveDays >= rules.liveLowerDays &&
              creator.liveHours >= rules.liveLowerHours
            ? rules.liveLowerPoints
            : 0;

      return {
        ...creator,
        recruitmentPoints,
        diamondMilestonePoints,
        liveMilestonePoints,
        totalPoints:
          recruitmentPoints +
          diamondMilestonePoints +
          liveMilestonePoints,
      };
    }
  );

  const qualifiedRecruits = uniqueCreators.filter(
    (creator) => creator.isNewRecruit
  ).length;

  const recruit50k = uniqueCreators.filter(
    (creator) =>
      creator.isNewRecruit &&
      creator.diamonds >= rules.recruitLowerThreshold &&
      creator.diamonds < rules.recruitUpperThreshold
  ).length;

  const recruit100k = uniqueCreators.filter(
    (creator) =>
      creator.isNewRecruit &&
      creator.diamonds >= rules.recruitUpperThreshold
  ).length;

  const live23_80 = uniqueCreators.filter(
    (creator) =>
      creator.liveDays >= rules.liveUpperDays &&
      creator.liveHours >= rules.liveUpperHours
  ).length;

  const live15_50 = uniqueCreators.filter(
    (creator) =>
      creator.liveDays >= rules.liveLowerDays &&
      creator.liveHours >= rules.liveLowerHours &&
      !(
        creator.liveDays >= rules.liveUpperDays &&
        creator.liveHours >= rules.liveUpperHours
      )
  ).length;

  const pointsBreakdown = {
    teamDiamonds: teamPoints,
    diamondGrowth: growthPoints,
    recruitment:
      qualifiedRecruits * rules.recruitPoints,
    recruit50k:
      recruit50k * rules.recruitLowerPoints,
    recruit100k:
      recruit100k * rules.recruitUpperPoints,
    live15_50:
      live15_50 * rules.liveLowerPoints,
    live23_80:
      live23_80 * rules.liveUpperPoints,
  };

  const calculatedPoints = Object.values(
    pointsBreakdown
  ).reduce((sum, points) => sum + points, 0);

  return {
    manager_key: managerName.trim().toLowerCase(),
    manager_name: managerName.trim(),
    team_diamonds: teamDiamonds,
    previous_month_diamonds: previousMonthDiamonds,
    diamond_growth: diamondGrowth,
    creator_count: uniqueCreators.length,
    qualified_recruits: qualifiedRecruits,
    recruit_50k: recruit50k,
    recruit_100k: recruit100k,
    live_15_50: live15_50,
    live_23_80: live23_80,
    calculated_points: calculatedPoints,
    adjustment_points: adjustmentPoints,
    total_points: calculatedPoints + adjustmentPoints,
    qualified:
      qualifiedRecruits >= rules.minimumRecruits &&
      teamDiamonds >= rules.minimumDiamonds,
    points_breakdown: pointsBreakdown,
    creator_breakdown: creatorBreakdown,
  };
}

export type AgentStanding = ReturnType<typeof scoreAgent>;

export function rankAgents(agents: AgentStanding[]) {
  const sorted = [...agents].sort(
    (a, b) => b.total_points - a.total_points
  );

  return sorted.map((agent, index) => ({
    ...agent,
    ranking: sorted.findIndex(
      (other) => other.total_points === agent.total_points
    ) + 1,
    leaderboard_position: index + 1,
  }));
}

export function projectedWinners(
  agents: AgentStanding[]
) {
  const eligible = rankAgents(agents).filter(
    (agent) => agent.qualified
  );

  const topThree = eligible.slice(0, 3);

  const growthCandidates = eligible
    .slice(3)
    .filter((agent) => (agent.diamond_growth ?? 0) > 0)
    .sort(
      (a, b) =>
        (b.diamond_growth ?? 0) -
        (a.diamond_growth ?? 0)
    );

  const winner = topThree[0] ?? null;

  const topCreators = winner
    ? [...winner.creator_breakdown]
        .sort((a, b) => b.diamonds - a.diamonds)
        .slice(0, 3)
    : [];

  const pointTie = eligible.some(
    (agent, index) =>
      index > 0 &&
      eligible[index - 1].total_points === agent.total_points
  );

  const growthTie =
    growthCandidates.length > 1 &&
    growthCandidates[0].diamond_growth ===
      growthCandidates[1].diamond_growth;

  const orderedCreators = winner
    ? [...winner.creator_breakdown].sort(
        (a, b) => b.diamonds - a.diamonds
      )
    : [];

  const creatorTie =
    orderedCreators.length > 3 &&
    orderedCreators[2].diamonds ===
      orderedCreators[3].diamonds;

  return {
    first: topThree[0] ?? null,
    second: topThree[1] ?? null,
    third: topThree[2] ?? null,
    growthWinner: growthCandidates[0] ?? null,
    topCreators,
    requiresTieReview: pointTie || growthTie || creatorTie,
    missingBaseline: eligible.some(
      (agent) => agent.previous_month_diamonds === null
    ),
  };
}
