import { authorizeLarkPublishedSchedule } from "./published-schedule-authorization";
import "server-only";

import { authorizeLarkEventAnnouncement } from "./event-authorization";

import { authorizeLarkDailyBattleSummary } from "./battle-summary-authorization";

import { createAdminClient } from "@/app/supabase/admin";
import { loadLarkBattle } from "./battles";
import {
  isFutureBattle,
  isLatestBattleChange,
  easternBattleTimeToUtc,
} from "./battle-safety";
import { buildLarkBattleMessage } from "./battle-messages";
import type { BattleNotificationKind } from "./battle-messages";

export async function authorizeLarkBattleNotification(
  job: {
    id: string;
  }
): Promise<boolean> {
  const db = createAdminClient();

  const { data: queued, error: queueError } = await db
    .from("lark_notification_queue")
    .select("*")
    .eq("id", job.id)
    .maybeSingle();

  if (queueError) throw queueError;

  if (
    queued?.notification_type === "battle_scheduling" &&
    queued?.battle_notification_kind === "published_schedule"
  ) {
    return authorizeLarkPublishedSchedule(job);
  }

  if (
    queued?.notification_type === "battle_scheduling" &&
    queued?.battle_notification_kind === "new_event"
  ) {
    return authorizeLarkEventAnnouncement(job);
  }

  if (
    queued?.notification_type === "battle_scheduling" &&
    queued?.battle_notification_kind === "daily_summary"
  ) {
    return authorizeLarkDailyBattleSummary(job);
  }

  if (
    !queued ||
    queued.status !== "processing" ||
    queued.notification_type !== "battle_scheduling" ||
    !queued.battle_match_id ||
    !queued.battle_event_id ||
    !queued.battle_agency_id ||
    !queued.battle_revision
  ) {
    return false;
  }

  const { data: settings, error: settingsError } = await db
    .from("lark_integration_settings")
    .select("enabled, configuration")
    .eq("feature_key", "battle_scheduling")
    .single();

  if (settingsError) throw settingsError;
  if (!settings.enabled) return false;

  const config = settings.configuration ?? {};

  const kind = queued.battle_notification_kind as BattleNotificationKind;

  const keys: Record<BattleNotificationKind, string> = {
    approved: "opponent_assignments",
    rescheduled: "schedule_changes",
    cancelled: "battle_cancellations",
    opponent_changed: "opponent_assignments",
    reminder: "pre_battle_reminders",
  };

  if (!keys[kind] || config[keys[kind]] !== true) {
    return false;
  }

  const battle = await loadLarkBattle(
    queued.battle_match_id
  );

  if (
    battle.event.id !== queued.battle_event_id ||
    battle.event.status !== "active" ||
    battle.revision !== queued.battle_revision ||
    !isFutureBattle(
      battle.date.event_date,
      battle.slot.slot_time
    )
  ) {
    return false;
  }

  if (kind === "cancelled") {
    if (battle.match.status !== "cancelled") {
      return false;
    }
  } else if (battle.match.status !== "approved") {
    return false;
  }

  if (kind === "reminder") {
    const reminderMinutes = Number(
      config.reminder_minutes ?? 60
    );

    if (![15, 30, 60, 120].includes(reminderMinutes)) {
      return false;
    }

    const battleAt = easternBattleTimeToUtc(
      battle.date.event_date,
      battle.slot.slot_time
    );

    const minutesUntilBattle =
      (battleAt.getTime() - Date.now()) / 60000;

    if (
      !Number.isFinite(minutesUntilBattle) ||
      minutesUntilBattle <= 2 ||
      minutesUntilBattle > reminderMinutes
    ) {
      return false;
    }
  }

  if (kind !== "reminder") {
    if (!queued.battle_change_id) return false;

    if (!(await isLatestBattleChange(
      queued.battle_match_id,
      queued.battle_change_id,
      kind
    ))) {
      return false;
    }
  }

  if (queued.recipient_type === "open_id") {
    if (
      config.agent_dms !== true ||
      !queued.battle_agent_user_id
    ) {
      return false;
    }
  } else if (queued.recipient_type === "chat_id") {
    if (
      config.agency_groups !== true ||
      kind === "reminder"
    ) {
      return false;
    }
  } else {
    return false;
  }

  const recipient = battle.recipients.find(r =>
    r.receiveId === queued.recipient_id &&
    r.receiveIdType === queued.recipient_type &&
    r.agencyId === queued.battle_agency_id &&
    r.agentUserId === queued.battle_agent_user_id
  );

  if (!recipient) return false;

  const expected = buildLarkBattleMessage(
    battle,
    recipient,
    kind
  );

  return (
    queued.title === expected.title &&
    queued.message === expected.message &&
    queued.href === expected.href
  );
}
