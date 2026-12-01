import "server-only";

import { createAdminClient } from "@/app/supabase/admin";
import { generateLarkNewEventMessage } from "./event-messages";

export async function authorizeLarkEventAnnouncement(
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
    queued.battle_notification_kind !== "new_event" ||
    queued.recipient_type !== "chat_id" ||
    !queued.battle_event_id ||
    !queued.battle_event_announcement_id ||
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

  if (
    !settings.enabled ||
    settings.configuration?.new_event_announcements !== true
  ) {
    return false;
  }

  const { data: announcement, error: announcementError } =
    await db
      .from("lark_event_announcements")
      .select("event_id, announcement_kind, status")
      .eq("id", queued.battle_event_announcement_id)
      .maybeSingle();

  if (announcementError) throw announcementError;

  if (
    !announcement ||
    announcement.event_id !== queued.battle_event_id ||
    announcement.announcement_kind !== "new_event" ||
    !["processing", "processed"].includes(
      announcement.status
    )
  ) {
    return false;
  }

  const { data: group, error: groupError } = await db
    .from("lark_chat_links")
    .select("chat_id")
    .eq("chat_id", queued.recipient_id)
    .eq("enabled", true)
    .eq("purpose", "announcements")
    .is("agency_id", null)
    .maybeSingle();

  if (groupError) throw groupError;
  if (!group) return false;

  const expected = await generateLarkNewEventMessage(
    queued.battle_event_id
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
