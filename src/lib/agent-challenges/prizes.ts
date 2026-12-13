export const ROYAL_GRIND_PRIZES = {
  first: 600,
  second: 300,
  third: 150,
  growth: 50,
  creatorGift: "Interstellar",
};

export type ChallengePrizes =
  typeof ROYAL_GRIND_PRIZES;

export function validatePrizes(
  input: unknown
): ChallengePrizes {
  if (!input || typeof input !== "object") {
    throw new Error("Invalid prize configuration.");
  }

  const values = input as Record<string, unknown>;
  const prizes = { ...ROYAL_GRIND_PRIZES };

  for (const key of [
    "first",
    "second",
    "third",
    "growth",
  ] as const) {
    const value = values[key];

    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < 0 ||
      value > 1000000 ||
      Math.abs(
        value * 100 - Math.round(value * 100)
      ) > 0.000001
    ) {
      throw new Error(
        "Invalid cash prize: " + key
      );
    }

    prizes[key] = value;
  }

  if (
    typeof values.creatorGift !== "string" ||
    values.creatorGift.trim().length > 100
  ) {
    throw new Error("Invalid creator gift.");
  }

  prizes.creatorGift = values.creatorGift.trim();

  return prizes;
}

export function encodePrizes(
  prizes: ChallengePrizes
) {
  return [
    { key: "first", amount: prizes.first },
    { key: "second", amount: prizes.second },
    { key: "third", amount: prizes.third },
    { key: "growth", amount: prizes.growth },
    {
      key: "creators",
      gift: prizes.creatorGift,
      quantity: prizes.creatorGift ? 3 : 0,
    },
  ];
}

export function decodePrizes(
  saved: unknown
): ChallengePrizes {
  if (!Array.isArray(saved)) {
    return { ...ROYAL_GRIND_PRIZES };
  }

  const prizes = { ...ROYAL_GRIND_PRIZES };

  for (const item of saved) {
    if (!item || typeof item !== "object") {
      continue;
    }

    if (
      item.key === "first" ||
      item.key === "second" ||
      item.key === "third" ||
      item.key === "growth"
    ) {
      const key = item.key as
        "first" | "second" | "third" | "growth";

      prizes[key] = Number(item.amount);
    }

    if (item.key === "creators") {
      prizes.creatorGift = String(item.gift ?? "");
    }
  }

  return validatePrizes(prizes);
}

export function cashPrizeTotal(
  prizes: ChallengePrizes
) {
  return (
    prizes.first +
    prizes.second +
    prizes.third +
    prizes.growth
  );
}

export function formatCash(value: number) {
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits:
      Number.isInteger(value) ? 0 : 2,
  });
}
