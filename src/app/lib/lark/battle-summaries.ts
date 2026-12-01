import "server-only";

import { createHash } from "node:crypto";
import { createAdminClient } from "@/app/supabase/admin";
import {
  formatBattleDate,
  formatBattleTime,
} from "./battles";

export async function generateDailyBattleSummary(
  agencyId: string,
  summaryDate: string
) {
  const db = createAdminClient();

  const { data: agency, error: agencyError } = await db
    .from("crownlink_agencies")
    .select("id, name, status")
    .eq("id", agencyId)
    .single();

  if (agencyError) throw agencyError;
  if (agency.status !== "active") return null;

  const { data: battles, error: battleError } = await db
    .from("lark_daily_battle_schedule")
    .select("*")
    .eq("agency_id", agencyId)
    .eq("event_date", summaryDate)
    .gt("battle_at", new Date().toISOString())
    .order("slot_time", { ascending: true })
    .order("match_id", { ascending: true });

  if (battleError) throw battleError;
  if (!battles?.length) return null;

  const uniqueBattles = Array.from(
    new Map(
      battles.map(battle => [
        battle.match_id,
        battle,
      ])
    ).values()
  );

  const normalize = (value: string) =>
    value.trim().toLowerCase();

  const username = (value: string) =>
    `@${value.trim().replace(/^@+/, "")}`;

  const lines = [
    `👑 Agency: ${agency.name}`,
    `📅 ${formatBattleDate(summaryDate)}`,
    "",
    `Total upcoming battles: ${uniqueBattles.length}`,
    "",
  ];

  for (const battle of uniqueBattles) {
    const oneIsOurs =
      normalize(battle.creator_one_agency) ===
      normalize(agency.name);

    const creator = oneIsOurs
      ? battle.creator_one
      : battle.creator_two;

    const opponent = oneIsOurs
      ? battle.creator_two
      : battle.creator_one;

    lines.push(
      `🕒 ${formatBattleTime(battle.slot_time)}`,
      `${username(creator)} vs. ${username(opponent)}`,
      `Event: ${battle.event_name}`,
      ""
    );
  }

  lines.push(
    "Good luck to all of today's creators! 👑",
    "",
    "Please check Bloodline Arena for any schedule updates."
  );

  const title = "⚔️ Today's Battle Schedule";
  const message = lines.join("\n").trim();

  const revision = createHash("sha256")
    .update(JSON.stringify([
      agencyId,
      summaryDate,
      title,
      message,
      uniqueBattles.map(battle => battle.match_id),
    ]))
    .digest("hex");

  return {
    agencyId,
    agencyName: agency.name,
    summaryDate,
    battleCount: uniqueBattles.length,
    title,
    message,
    revision,
    href: "/portal",
  };
}
