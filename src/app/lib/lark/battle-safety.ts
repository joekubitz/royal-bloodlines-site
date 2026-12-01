import "server-only";

import { createAdminClient } from "@/app/supabase/admin";
import type { BattleNotificationKind } from "./battle-messages";

export function easternBattleTimeToUtc(
  date: string,
  time: string
): Date {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute, second = 0] = time.split(":").map(Number);

  const target = Date.UTC(
    year, month - 1, day, hour, minute, second
  );

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  let timestamp = target;

  for (let i = 0; i < 3; i++) {
    const parts = Object.fromEntries(
      formatter.formatToParts(new Date(timestamp))
        .filter(part => part.type !== "literal")
        .map(part => [part.type, Number(part.value)])
    );

    const local = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second
    );

    timestamp += target - local;
  }

  return new Date(timestamp);
}

export function isFutureBattle(
  date: string,
  time: string
) {
  return (
    easternBattleTimeToUtc(date, time).getTime() >
    Date.now()
  );
}

export async function isLatestBattleChange(
  matchId: string,
  changeId: string,
  kind: BattleNotificationKind
) {
  const db = createAdminClient();

  const { data: latest, error } = await db
    .from("lark_battle_changes")
    .select("id, change_type")
    .eq("match_id", matchId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;

  return (
    latest?.id === changeId &&
    latest?.change_type === kind
  );
}
