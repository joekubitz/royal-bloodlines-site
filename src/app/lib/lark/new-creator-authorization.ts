import "server-only";

import { createAdminClient } from "@/app/supabase/admin";
import { loadNewCreatorRecipients } from "./new-creator-recipients";
import { generateNewCreatorMessage } from "./new-creator-messages";

export async function authorizeLarkNewCreatorAlert(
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
    queued.notification_type !== "new_creator_alerts" ||
    queued.recipient_type !== "open_id" ||
    !queued.new_creator_event_id ||
    !queued.new_creator_agent_user_id ||
    !queued.new_creator_revision
  ) {
    return false;
  }

  const { data: settings, error: settingsError } = await db
    .from("lark_integration_settings")
    .select("enabled, configuration")
    .eq("feature_key", "new_creator_alerts")
    .single();

  if (settingsError) throw settingsError;

  const config = settings.configuration ?? {};

  if (!settings.enabled || config.agent_dms !== true) {
    return false;
  }

  const { data: event, error: eventError } = await db
    .from("lark_new_creator_events")
    .select("*")
    .eq("id", queued.new_creator_event_id)
    .maybeSingle();

  if (eventError) throw eventError;

  if (
    !event ||
    !["processing", "processed"].includes(event.status) ||
    !event.backstage_manager ||
    !event.import_id
  ) {
    return false;
  }

  const recipients = await loadNewCreatorRecipients(
    event.backstage_manager
  );

  const authorized = recipients.some(agent =>
    agent.userId === queued.new_creator_agent_user_id &&
    agent.openId === queued.recipient_id
  );

  if (!authorized) return false;

  const { data: imported, error: importError } = await db
    .from("backstage_imports")
    .select("data_period")
    .eq("id", event.import_id)
    .single();

  if (importError) throw importError;

  const period = String(imported.data_period ?? "")
    .match(/^(\d{4}-\d{2}-\d{2})\s*~\s*(\d{4}-\d{2}-\d{2})$/);

  if (!period) return false;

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

  const reportEnd = new Date(period[2] + "T00:00:00Z");

  if (
    !Number.isFinite(reportEnd.getTime()) ||
    reportEnd.toISOString().slice(0, 10) !== period[2]
  ) {
    return false;
  }

  const ageDays = (
    new Date(today + "T00:00:00Z").getTime() -
    reportEnd.getTime()
  ) / 86400000;

  if (
    !Number.isFinite(ageDays) ||
    ageDays < 0 ||
    ageDays > Number(config.max_data_age_days ?? 7)
  ) {
    return false;
  }

  const { data: latest, error: latestError } = await db
    .from("backstage_imports")
    .select("id")
    .eq("is_monthly_snapshot", false)
    .order("imported_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (latestError) throw latestError;
  if (!latest) return false;

  const { data: creator, error: creatorError } = await db
    .from("backstage_creator_stats")
    .select("username, manager")
    .eq("import_id", latest.id)
    .eq("creator_id", event.creator_id)
    .maybeSingle();

  if (creatorError) throw creatorError;

  if (
    !creator ||
    creator.manager !== event.backstage_manager
  ) {
    return false;
  }

  const expected = await generateNewCreatorMessage(
    {
      ...event,
      username: creator.username,
    },
    config
  );

  if (!expected) return false;

  const unchanged =
    expected.revision === queued.new_creator_revision &&
    expected.title === queued.title &&
    expected.message === queued.message &&
    expected.href === queued.href;

  if (unchanged) return true;

  // Refresh changed content only before the first delivery.
  if (queued.attempts !== 1) return false;

  const { data: updated, error: updateError } = await db
    .from("lark_notification_queue")
    .update({
      title: expected.title,
      message: expected.message,
      href: expected.href,
      new_creator_revision: expected.revision,
    })
    .eq("id", queued.id)
    .eq("status", "processing")
    .eq("attempts", queued.attempts)
    .select("id")
    .maybeSingle();

  if (updateError) throw updateError;

  return Boolean(updated);
}
