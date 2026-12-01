import "server-only";

import { createAdminClient } from "@/app/supabase/admin";
import { generateDailyBattleSummary } from "./battle-summaries";

export async function authorizeLarkDailyBattleSummary(
  job: { id: string }
): Promise<boolean> {
  const db = createAdminClient();

  const { data: queued, error: queueError } = await db
    .from("lark_notification_queue")
    .select("*")
    .eq("id", job.id)
    .maybeSingle();

  if (queueError) throw queueError;

  if (
    !queued ||
    queued.status !== "processing" ||
    queued.notification_type !== "battle_scheduling" ||
    queued.battle_notification_kind !== "daily_summary" ||
    queued.recipient_type !== "chat_id" ||
    !queued.battle_agency_id ||
    !queued.battle_summary_date ||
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

  const config = settings.configuration ?? {};

  if (
    !settings.enabled ||
    config.daily_battle_summary !== true ||
    config.agency_groups !== true
  ) {
    return false;
  }

  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Chicago",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(new Date())
      .filter(part => part.type !== "literal")
      .map(part => [part.type, part.value])
  );

  const today =
    `${parts.year}-${parts.month}-${parts.day}`;

  if (queued.battle_summary_date !== today) {
    return false;
  }

  const { data: group, error: groupError } = await db
    .from("lark_battle_group_directory")
    .select("chat_id, agency_id")
    .eq("chat_id", queued.recipient_id)
    .eq("agency_id", queued.battle_agency_id)
    .maybeSingle();

  if (groupError) throw groupError;
  if (!group) return false;

  const expected = await generateDailyBattleSummary(
    queued.battle_agency_id,
    queued.battle_summary_date
  );

  if (!expected) return false;

  const unchanged =
    expected.revision === queued.battle_revision &&
    expected.title === queued.title &&
    expected.message === queued.message &&
    expected.href === queued.href;

  if (unchanged) return true;

  if (
    Buffer.byteLength(
      expected.title + "\\n\\n" + expected.message,
      "utf8"
    ) > 12000
  ) {
    return false;
  }

  // Refresh only before the first delivery attempt.
  // Avoid changing a message that may already have
  // been accepted by Lark during an earlier attempt.
  if (
    queued.attempts !== 1 ||
    queued.sent_at ||
    queued.lark_message_id
  ) {
    return false;
  }

  const { data: refreshed, error: refreshError } =
    await db
      .from("lark_notification_queue")
      .update({
        title: expected.title,
        message: expected.message,
        href: expected.href,
        battle_revision: expected.revision,
      })
      .eq("id", queued.id)
      .eq("status", "processing")
      .eq("attempts", 1)
      .is("sent_at", null)
      .is("lark_message_id", null)
      .eq("battle_revision", queued.battle_revision)
      .select("id")
      .maybeSingle();

  if (refreshError) throw refreshError;

  return Boolean(refreshed);
}
