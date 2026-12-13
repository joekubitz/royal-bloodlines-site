import {
  ROYAL_GRIND_RULES,
  type ChallengeRules,
} from "./scoring";

export function resolveChallengeRules(
  saved: unknown,
  minimumRecruits: number,
  minimumDiamonds: number
): ChallengeRules {
  const rules = { ...ROYAL_GRIND_RULES };

  if (
    saved &&
    typeof saved === "object" &&
    !Array.isArray(saved)
  ) {
    const values = saved as Record<string, unknown>;

    for (const key of Object.keys(rules) as
      (keyof ChallengeRules)[]) {
      if (!(key in values)) continue;

      const value = values[key];

      if (
        typeof value !== "number" ||
        !Number.isSafeInteger(value) ||
        value < 0
      ) {
        throw new Error(
          "Invalid scoring rule: " + key
        );
      }

      rules[key] = value;
    }
  }

  rules.minimumRecruits = minimumRecruits;
  rules.minimumDiamonds = minimumDiamonds;

  if (
    rules.teamDiamondStep <= 0 ||
    rules.growthStep <= 0 ||
    rules.recruitUpperThreshold <=
      rules.recruitLowerThreshold ||
    rules.liveUpperDays < rules.liveLowerDays ||
    rules.liveUpperHours < rules.liveLowerHours ||
    !Number.isSafeInteger(minimumRecruits) ||
    !Number.isSafeInteger(minimumDiamonds) ||
    minimumRecruits < 0 ||
    minimumDiamonds < 0
  ) {
    throw new Error(
      "Invalid challenge scoring configuration."
    );
  }

  return rules;
}
