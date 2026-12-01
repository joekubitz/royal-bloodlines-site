import {
  publicationRecipientRevision,
  type PublicationRecipient,
} from "./publication-recipients";
import "server-only";

import { createAdminClient } from "@/app/supabase/admin";
import { generateLarkPublishedSchedule } from "./published-schedules";

export async function authorizeLarkPublishedSchedule(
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
    queued.battle_notification_kind !== "published_schedule" ||
    queued.recipient_type !== "chat_id" ||
    !queued.battle_event_id ||
    !queued.battle_agency_id ||
    !queued.battle_event_announcement_id ||
    !queued.battle_revision ||
    !queued.battle_publication_revision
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
    config.published_schedule_announcements !== true ||
    config.agency_groups !== true
  ) {
    return false;
  }

  const { data: publication, error: publicationError } =
    await db
      .from("lark_event_announcements")
      .select("*")
      .eq("id", queued.battle_event_announcement_id)
      .maybeSingle();

  if (publicationError) throw publicationError;

  if (
    !publication ||
    publication.event_id !== queued.battle_event_id ||
    publication.announcement_kind !== "published_schedule" ||
    publication.revision !== queued.battle_publication_revision ||
    !publication.published_by ||
    !publication.published_at ||
    !["processing", "processed"].includes(publication.status)
  ) {
    return false;
  }

  const snapshot = publication.recipient_snapshot as
    PublicationRecipient[] | null;

  if (
    !Array.isArray(snapshot) ||
    !publication.recipient_revision ||
    queued.battle_recipient_revision !==
      publication.recipient_revision ||
    publicationRecipientRevision(snapshot) !==
      publication.recipient_revision ||
    !snapshot.some(recipient =>
      recipient.agency_id === queued.battle_agency_id &&
      recipient.chat_id === queued.recipient_id
    )
  ) {
    return false;
  }

  const { data: roles, error: roleError } = await db
    .from("user_roles")
    .select("role, status")
    .eq("user_id", publication.published_by);

  if (roleError) throw roleError;

  if (!roles?.some(
    role =>
      role.role === "admin" &&
      role.status === "active"
  )) {
    return false;
  }

  const { data: latest, error: latestError } = await db
    .from("lark_event_announcements")
    .select("id")
    .eq("event_id", queued.battle_event_id)
    .eq("announcement_kind", "published_schedule")
    .order("published_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (latestError) throw latestError;
  if (latest?.id !== publication.id) return false;

  const { data: group, error: groupError } = await db
    .from("lark_battle_group_directory")
    .select("chat_id, agency_id")
    .eq("chat_id", queued.recipient_id)
    .eq("agency_id", queued.battle_agency_id)
    .maybeSingle();

  if (groupError) throw groupError;
  if (!group) return false;

  const expected = await generateLarkPublishedSchedule(
    queued.battle_event_id,
    queued.battle_agency_id
  );

  if (!expected) return false;

  return (
    expected.publicationRevision ===
      queued.battle_publication_revision &&
    expected.revision === queued.battle_revision &&
    expected.title === queued.title &&
    expected.message === queued.message &&
    expected.href === queued.href
  );
}
