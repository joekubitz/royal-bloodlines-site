import "server-only";

import { createAdminClient } from "@/app/supabase/admin";
import { queueLarkBattleNotification } from "./battle-delivery";
import { easternBattleTimeToUtc } from "./battle-safety";

export async function processLarkBattleReminders() {
  const db = createAdminClient();

  const summary = {
    checked: 0,
    eligible: 0,
    queued: 0,
    skipped: 0,
    failed: 0,
  };

  const { data: settings, error: settingsError } = await db
    .from("lark_integration_settings")
    .select("enabled, configuration")
    .eq("feature_key", "battle_scheduling")
    .single();

  if (settingsError) throw settingsError;

  const config = settings.configuration ?? {};

  if (
    !settings.enabled ||
    config.pre_battle_reminders !== true ||
    config.agent_dms !== true
  ) {
    return summary;
  }

  const reminderMinutes = Number(
    config.reminder_minutes ?? 60
  );

  if (![15, 30, 60, 120].includes(reminderMinutes)) {
    throw new Error("Invalid battle reminder interval.");
  }

  const now = new Date();

  const easternDate = (date: Date) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);

  const today = easternDate(now);

  const tomorrowDate = new Date(
    today + "T12:00:00Z"
  );

  tomorrowDate.setUTCDate(
    tomorrowDate.getUTCDate() + 1
  );

  const tomorrow = tomorrowDate
    .toISOString()
    .slice(0, 10);

  const { data: dates, error: dateError } = await db
    .from("crownlink_event_dates")
    .select("id, event_id, event_date")
    .in("event_date", [today, tomorrow]);

  if (dateError) throw dateError;
  if (!dates?.length) return summary;

  const dateMap = new Map(
    dates.map(date => [date.id, date])
  );

  const { data: matches, error: matchError } = await db
    .from("crownlink_matches")
    .select("id, event_id, event_date_id, schedule_slot_id")
    .eq("status", "approved")
    .in("event_date_id", dates.map(date => date.id));

  if (matchError) throw matchError;
  if (!matches?.length) return summary;

  const slotIds = Array.from(
    new Set(
      matches
        .map(match => match.schedule_slot_id)
        .filter(Boolean)
    )
  );

  if (!slotIds.length) return summary;

  const { data: slots, error: slotError } = await db
    .from("crownlink_schedule_slots")
    .select("id, event_id, event_date_id, slot_time")
    .in("id", slotIds);

  if (slotError) throw slotError;

  const slotMap = new Map(
    (slots ?? []).map(slot => [slot.id, slot])
  );

  for (const match of matches) {
    summary.checked++;

    const date = dateMap.get(match.event_date_id);
    const slot = slotMap.get(match.schedule_slot_id);

    if (
      !date ||
      !slot ||
      date.event_id !== match.event_id ||
      slot.event_id !== match.event_id ||
      slot.event_date_id !== date.id
    ) {
      summary.skipped++;
      continue;
    }

    const battleAt = easternBattleTimeToUtc(
      date.event_date,
      slot.slot_time
    );

    const minutesUntilBattle =
      (battleAt.getTime() - Date.now()) / 60000;

    if (
      !Number.isFinite(minutesUntilBattle) ||
      minutesUntilBattle <= 2 ||
      minutesUntilBattle > reminderMinutes
    ) {
      continue;
    }

    summary.eligible++;

    try {
      const result = await queueLarkBattleNotification({
        matchId: match.id,
        kind: "reminder",
      });

      summary.queued += result.queued;
      summary.skipped += result.skipped;

    } catch (error) {
      summary.failed++;

      console.error(
        "LARK BATTLE REMINDER ERROR:",
        match.id,
        error
      );
    }
  }

  return summary;
}
