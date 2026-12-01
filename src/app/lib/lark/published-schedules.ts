import "server-only";

import { createHash } from "node:crypto";
import { createAdminClient } from "@/app/supabase/admin";
import {
  formatBattleDate,
  formatBattleTime,
} from "./battles";

export async function loadPublishedSchedule(eventId: string) {
  const db = createAdminClient();

  const { data: event, error: eventError } = await db
    .from("crownlink_events")
    .select("id, name, status")
    .eq("id", eventId)
    .maybeSingle();

  if (eventError) throw eventError;
  if (!event || event.status !== "active") return null;

  const { data: battles, error: battleError } = await db
    .from("lark_daily_battle_schedule")
    .select("*")
    .eq("event_id", eventId)
    .gt("battle_at", new Date().toISOString())
    .order("event_date", { ascending: true })
    .order("slot_time", { ascending: true })
    .order("match_id", { ascending: true })
    .order("agency_id", { ascending: true })
    .limit(1000);

  if (battleError) throw battleError;
  if (!battles?.length) return null;

  if (battles.length >= 1000) {
    throw new Error(
      "Schedule exceeds the supported publication size."
    );
  }

  const revision = createHash("sha256")
    .update(JSON.stringify([
      event.id,
      event.name,
      battles,
    ]))
    .digest("hex");

  return {
    event,
    battles,
    revision,
    battleCount: new Set(
      battles.map(battle => battle.match_id)
    ).size,
    agencyCount: new Set(
      battles.map(battle => battle.agency_id)
    ).size,
  };
}

export async function generateLarkPublishedSchedule(
  eventId: string,
  agencyId: string
) {
  const schedule = await loadPublishedSchedule(eventId);

  if (!schedule) return null;

  const agencyBattles = schedule.battles.filter(
    battle => battle.agency_id === agencyId
  );

  const battles = Array.from(
    new Map(
      agencyBattles.map(battle => [
        battle.match_id,
        battle,
      ])
    ).values()
  );

  if (!battles.length) return null;

  const agencyName = battles[0].agency_name;

  const normalize = (value: string) =>
    value.trim().toLowerCase();

  const username = (value: string) =>
    `@${value.trim().replace(/^@+/, "")}`;

  const lines = [
    `🏆 ${schedule.event.name}`,
    `👑 Agency: ${agencyName}`,
    "",
    `Total upcoming battles: ${battles.length}`,
    "",
  ];

  let previousDate = "";

  for (const battle of battles) {
    if (battle.event_date !== previousDate) {
      if (previousDate) lines.push("");

      lines.push(
        `📅 ${formatBattleDate(battle.event_date)}`,
        ""
      );

      previousDate = battle.event_date;
    }

    const oneIsOurs =
      normalize(battle.creator_one_agency) ===
      normalize(agencyName);

    const creator = oneIsOurs
      ? battle.creator_one
      : battle.creator_two;

    const opponent = oneIsOurs
      ? battle.creator_two
      : battle.creator_one;

    lines.push(
      `🕒 ${formatBattleTime(battle.slot_time)}`,
      `${username(creator)} vs. ${username(opponent)}`,
      ""
    );
  }

  lines.push(
    "Please ensure your creators are aware of their scheduled battles.",
    "",
    "All times are Eastern Time.",
    "",
    "Check Bloodline Arena for the latest schedule and updates."
  );

  const title = "📢 Official Battle Schedule Released!";
  const message = lines.join("\n").trim();
  const href = "/portal";

  if (
    Buffer.byteLength(title + "\n\n" + message, "utf8")
      > 12000
  ) {
    throw new Error(
      "Published schedule exceeds message size limit."
    );
  }

  const revision = createHash("sha256")
    .update(JSON.stringify([
      eventId,
      agencyId,
      title,
      message,
      href,
    ]))
    .digest("hex");

  return {
    eventId,
    agencyId,
    agencyName,
    title,
    message,
    href,
    revision,
    publicationRevision: schedule.revision,
    battleCount: battles.length,
  };
}
