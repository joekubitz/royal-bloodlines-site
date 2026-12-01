import "server-only";

import { createAdminClient } from "@/app/supabase/admin";

type BattleNotificationType =
  | "battle_assigned"
  | "battle_changed"
  | "battle_cancelled"
  | "battle_1_hour";

type BattleNotification = {
  matchId: string;
  userId: string;
  type: BattleNotificationType;
  title: string;
  message: string;
  revision?: string;
};

export async function queueBattleNotification(
  notification: BattleNotification
) {
  const db = createAdminClient();

  const { data: match, error: matchError } = await db
    .from("crownlink_matches")
    .select("creator_one_id, creator_two_id, event_date_id, schedule_slot_id")
    .eq("id", notification.matchId)
    .maybeSingle();

  if (matchError || !match) {
    console.error("BATTLE REVISION LOOKUP FAILED:", matchError);
    return { success: false };
  }

  const matchRevision = [
    match.creator_one_id,
    match.creator_two_id,
    match.event_date_id,
    match.schedule_slot_id,
  ].join(":");

  const expiresAt = new Date(
    Date.now() +
    (notification.type === "battle_1_hour"
      ? 20 * 60 * 1000
      : 24 * 60 * 60 * 1000)
  ).toISOString();

  const dedupeKey = [
    notification.matchId,
    notification.userId,
    notification.type,
    notification.revision || "initial",
  ].join(":");

  const { error } = await db
    .from("crownlink_notification_queue")
    .upsert({
      match_id: notification.matchId,
      user_id: notification.userId,
      notification_type: notification.type,
      title: notification.title,
      message: notification.message,
      href: "/bloodline-arena/battles",
      dedupe_key: dedupeKey,
      match_revision: matchRevision,
      expires_at: expiresAt,
      send_website: true,
      send_ios: true,
    }, {
      onConflict: "dedupe_key",
      ignoreDuplicates: true,
    });

  if (error) {
    console.error("BATTLE NOTIFICATION QUEUE ERROR:", error);
    return { success: false };
  }

  return { success: true };
}
