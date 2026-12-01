import "server-only";

import { createHash } from "node:crypto";
import { createAdminClient } from "@/app/supabase/admin";
import { loadLarkBattle } from "./battles";
import {
  isFutureBattle,
  isLatestBattleChange,
} from "./battle-safety";
import {
  buildLarkBattleMessage,
  type BattleNotificationKind,
} from "./battle-messages";

export async function queueLarkBattleNotification({
  matchId,
  kind,
  changeId,
}: {
  matchId: string;
  kind: BattleNotificationKind;
  changeId?: string;
}) {
  const db = createAdminClient();

  const summary = {
    recipients: 0,
    queued: 0,
    skipped: 0,
  };

  const { data: settings, error: settingsError } = await db
    .from("lark_integration_settings")
    .select("enabled, configuration")
    .eq("feature_key", "battle_scheduling")
    .single();

  if (settingsError) throw settingsError;

  if (!settings.enabled) {
    return summary;
  }

  const config = settings.configuration ?? {};

  const configKeys: Record<BattleNotificationKind, string> = {
    approved: "opponent_assignments",
    rescheduled: "schedule_changes",
    cancelled: "battle_cancellations",
    opponent_changed: "opponent_assignments",
    reminder: "pre_battle_reminders",
  };

  if (config[configKeys[kind]] !== true) {
    return summary;
  }

  const battle = await loadLarkBattle(matchId);

  if (battle.event.status !== "active") {
    return summary;
  }

  if (!isFutureBattle(
    battle.date.event_date,
    battle.slot.slot_time
  )) {
    return summary;
  }

  if (
    changeId &&
    !(await isLatestBattleChange(matchId, changeId, kind))
  ) {
    return summary;
  }

  if (kind === "cancelled") {
    if (battle.match.status !== "cancelled") {
      return summary;
    }
  } else if (battle.match.status !== "approved") {
    return summary;
  }

  // Only reminders are permitted without a change record.
  if (kind !== "reminder" && !changeId) {
    throw new Error("Battle change ID is required.");
  }

  if (changeId) {
    const { data: change, error: changeError } = await db
      .from("lark_battle_changes")
      .select("match_id, event_id, change_type, status")
      .eq("id", changeId)
      .single();

    if (changeError) throw changeError;

    if (
      change.match_id !== matchId ||
      change.event_id !== battle.event.id ||
      change.change_type !== kind ||
      change.status !== "processing"
    ) {
      throw new Error("Invalid battle change record.");
    }
  }

  const recipients = battle.recipients.filter(recipient =>
    recipient.receiveIdType === "open_id"
      ? config.agent_dms === true
      : config.agency_groups === true &&
        kind !== "reminder"
  );

  summary.recipients = recipients.length;

  for (const recipient of recipients) {
    const message = buildLarkBattleMessage(
      battle,
      recipient,
      kind
    );

    const dedupeKey = createHash("sha256")
      .update(JSON.stringify([
        "battle_scheduling",
        matchId,
        kind,
        changeId ?? battle.revision,
        recipient.receiveIdType,
        recipient.receiveId,
      ]))
      .digest("hex");

    if (kind === "reminder") {
      const { data: existing, error: lookupError } =
        await db
          .from("lark_notification_queue")
          .select("id")
          .eq("dedupe_key", `battle:${dedupeKey}`)
          .maybeSingle();

      if (lookupError) throw lookupError;

      if (existing) {
        summary.skipped++;
        continue;
      }
    }

    const { error } = await db
      .from("lark_notification_queue")
      .insert({
        notification_type: "battle_scheduling",
        recipient_type: recipient.receiveIdType,
        recipient_id: recipient.receiveId,
        title: message.title,
        message: message.message,
        href: message.href,
        dedupe_key: `battle:${dedupeKey}`,
        battle_match_id: matchId,
        battle_event_id: battle.event.id,
        battle_change_id: changeId ?? null,
        battle_agent_user_id: recipient.agentUserId,
        battle_agency_id: recipient.agencyId,
        battle_notification_kind: kind,
        battle_revision: battle.revision,
        status: "pending",
      });

    if (error?.code === "23505") {
      summary.skipped++;
      continue;
    }

    if (error) throw error;

    summary.queued++;
  }

  return summary;
}
