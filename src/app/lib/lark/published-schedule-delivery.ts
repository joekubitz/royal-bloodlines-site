import {
  publicationRecipientRevision,
  type PublicationRecipient,
} from "./publication-recipients";
import "server-only";

import { createHash } from "node:crypto";
import { createAdminClient } from "@/app/supabase/admin";
import {
  loadPublishedSchedule,
  generateLarkPublishedSchedule,
} from "./published-schedules";

export async function queueLarkPublishedSchedule(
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
    config.published_schedule_announcements !== true ||
    config.agency_groups !== true
  ) {
    return summary;
  }

  const { data: publication, error: publicationError } =
    await db
      .from("lark_event_announcements")
      .select("*")
      .eq("id", announcementId)
      .single();

  if (publicationError) throw publicationError;

  if (
    publication.status !== "processing" ||
    publication.announcement_kind !== "published_schedule" ||
    !publication.published_at ||
    !publication.published_by
  ) {
    return summary;
  }

  const schedule = await loadPublishedSchedule(
    publication.event_id
  );

  if (
    !schedule ||
    schedule.revision !== publication.revision
  ) {
    return summary;
  }

  const agencyIds = [
    ...new Set(
      schedule.battles.map(battle => battle.agency_id)
    ),
  ];

  const { data: groups, error: groupError } = await db
    .from("lark_battle_group_directory")
    .select("chat_id, agency_id")
    .in("agency_id", agencyIds);

  if (groupError) throw groupError;

  const snapshot = publication.recipient_snapshot as PublicationRecipient[] | null;

  if (
    !Array.isArray(snapshot) ||
    !publication.recipient_revision ||
    publicationRecipientRevision(snapshot) !==
      publication.recipient_revision
  ) {
    return summary;
  }

  const allowedGroups = (groups ?? []).filter(group =>
    snapshot.some(recipient =>
      recipient.agency_id === group.agency_id &&
      recipient.chat_id === group.chat_id
    )
  );

  summary.recipients = allowedGroups.length;

  const messages = new Map<
    string,
    Awaited<ReturnType<typeof generateLarkPublishedSchedule>>
  >();

  for (const group of allowedGroups) {
    if (!messages.has(group.agency_id)) {
      messages.set(
        group.agency_id,
        await generateLarkPublishedSchedule(
          publication.event_id,
          group.agency_id
        )
      );
    }

    const generated = messages.get(group.agency_id);

    if (
      !generated ||
      generated.publicationRevision !== publication.revision
    ) {
      continue;
    }

    const { data: previousDelivery, error: previousError } =
      await db
        .from("lark_notification_queue")
        .select("id")
        .eq("notification_type", "battle_scheduling")
        .eq("battle_notification_kind", "published_schedule")
        .eq("battle_event_id", publication.event_id)
        .eq("battle_agency_id", group.agency_id)
        .eq("recipient_type", "chat_id")
        .eq("recipient_id", group.chat_id)
        .eq("battle_revision", generated.revision)
        .eq("status", "sent")
        .limit(1)
        .maybeSingle();

    if (previousError) throw previousError;

    if (previousDelivery) {
      summary.skipped++;
      continue;
    }

    const dedupeKey = createHash("sha256")
      .update(JSON.stringify([
        "published_schedule",
        publication.id,
        group.agency_id,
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
        dedupe_key: `published-schedule:${dedupeKey}`,
        battle_event_id: publication.event_id,
        battle_agency_id: group.agency_id,
        battle_event_announcement_id: publication.id,
        battle_notification_kind: "published_schedule",
        battle_revision: generated.revision,
        battle_publication_revision: publication.revision,
        battle_recipient_revision: publication.recipient_revision,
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
