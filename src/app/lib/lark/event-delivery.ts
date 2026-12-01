import "server-only";

import { createHash } from "node:crypto";
import { createAdminClient } from "@/app/supabase/admin";
import { generateLarkNewEventMessage } from "./event-messages";

export async function queueLarkEventAnnouncement(
  announcementId: string
) {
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

  const config = settings.configuration ?? {};

  if (
    !settings.enabled ||
    config.new_event_announcements !== true
  ) {
    return summary;
  }

  const { data: announcement, error: announcementError } =
    await db
      .from("lark_event_announcements")
      .select("*")
      .eq("id", announcementId)
      .single();

  if (announcementError) throw announcementError;

  if (
    announcement.status !== "processing" ||
    announcement.announcement_kind !== "new_event"
  ) {
    return summary;
  }

  const generated = await generateLarkNewEventMessage(
    announcement.event_id
  );

  if (!generated) return summary;

  const { data: groups, error: groupError } = await db
    .from("lark_chat_links")
    .select("chat_id, chat_name")
    .eq("enabled", true)
    .eq("purpose", "announcements")
    .is("agency_id", null);

  if (groupError) throw groupError;

  summary.recipients = groups?.length ?? 0;

  for (const group of groups ?? []) {
    const dedupeKey = createHash("sha256")
      .update(JSON.stringify([
        "new_event",
        announcement.event_id,
        group.chat_id,
      ]))
      .digest("hex");

    const { error } = await db
      .from("lark_notification_queue")
      .insert({
        notification_type: "battle_scheduling",
        recipient_type: "chat_id",
        recipient_id: group.chat_id,
        title: generated.title,
        message: generated.message,
        href: generated.href,
        dedupe_key: `event-announcement:${dedupeKey}`,
        battle_event_id: announcement.event_id,
        battle_event_announcement_id: announcement.id,
        battle_notification_kind: "new_event",
        battle_revision: generated.revision,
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
