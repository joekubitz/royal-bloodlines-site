import "server-only";

import {
  loadLarkBattle,
  formatBattleDate,
  formatBattleTime,
  type BattleRecipient,
} from "./battles";

export type BattleNotificationKind =
  | "approved"
  | "rescheduled"
  | "cancelled"
  | "opponent_changed"
  | "reminder";

type Battle = Awaited<ReturnType<typeof loadLarkBattle>>;

export function buildLarkBattleMessage(
  battle: Battle,
  recipient: BattleRecipient,
  kind: BattleNotificationKind
) {
  const titles: Record<BattleNotificationKind, string> = {
    approved: "⚔️ New Battle Scheduled",
    rescheduled: "📅 Battle Schedule Updated",
    cancelled: "❌ Battle Cancelled",
    opponent_changed: "🔄 Battle Opponent Updated",
    reminder: "⏰ Upcoming Battle Reminder",
  };

  const descriptions: Record<BattleNotificationKind, string> = {
    approved:
      "A new battle has been scheduled for your team.",
    rescheduled:
      "A battle involving your team has a new date or time.",
    cancelled:
      "The following battle has been cancelled.",
    opponent_changed:
      "A battle involving your team has an updated matchup.",
    reminder:
      "Your team has an upcoming scheduled battle.",
  };

  const creators = [
    battle.creatorOne,
    battle.creatorTwo,
  ];

  const assignedCreators = creators.filter(creator => {
    if (creator.agency_id !== recipient.agencyId) {
      return false;
    }

    if (recipient.receiveIdType === "open_id") {
      return (
        creator.agent_user_id === recipient.agentUserId &&
        creator.agent_lark_open_id === recipient.receiveId
      );
    }

    return true;
  });

  if (!assignedCreators.length) {
    throw new Error("Unauthorized battle recipient.");
  }

  const username = (value: string) =>
    `@${value.trim().replace(/^@+/, "")}`;

  const lines = [
    descriptions[kind],
    "",
    `🏆 Event: ${battle.event.name}`,
    `📅 Date: ${formatBattleDate(battle.date.event_date)}`,
    `🕒 Time: ${formatBattleTime(battle.slot.slot_time)}`,
    "",
  ];

  for (const creator of assignedCreators) {
    const opponent = creators.find(
      c => c.creator_user_id !== creator.creator_user_id
    );

    if (!opponent) continue;

    lines.push(
      `👤 Your Creator: ${username(creator.tiktok_username)}`,
      `⚔️ Opponent: ${username(opponent.tiktok_username)}`,
      `Opponent Agency: ${opponent.agency_name}`,
      ""
    );
  }

  if (kind === "cancelled") {
    lines.push(
      "Please review Bloodline Arena for any future matchup."
    );
  } else if (
    kind === "rescheduled" ||
    kind === "opponent_changed"
  ) {
    lines.push(
      "Please make sure your creator is aware of this update."
    );
  } else if (kind === "reminder") {
    lines.push(
      "Please ensure your creator is prepared for their battle."
    );
  }

  return {
    title: titles[kind],
    message: lines.join("\n").trim(),
    href: "/portal",
  };
}
