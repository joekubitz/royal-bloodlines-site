import "server-only";

import { createAdminClient } from "@/app/supabase/admin";
import { createHash } from "node:crypto";
import { loadNewCreatorRecipients } from "./new-creator-recipients";
import { generateNewCreatorMessage } from "./new-creator-messages";

export async function queueNewCreatorEvent(eventId: string) {
  const db = createAdminClient();

  const summary = {
    recipients: 0,
    queued: 0,
    skipped: 0,
  };

  const { data: settings, error: settingsError } = await db
    .from("lark_integration_settings")
    .select("enabled, configuration")
    .eq("feature_key", "new_creator_alerts")
    .single();

  if (settingsError) throw settingsError;

  const config = settings.configuration ?? {};

  if (!settings.enabled || config.agent_dms !== true) {
    return summary;
  }

  const { data: event, error: eventError } = await db
    .from("lark_new_creator_events")
    .select("*")
    .eq("id", eventId)
    .single();

  if (eventError) throw eventError;

  if (
    event.status !== "processing" ||
    !event.backstage_manager ||
    !event.import_id
  ) {
    return summary;
  }

  const { data: imported, error: importError } = await db
    .from("backstage_imports")
    .select("imported_at, data_period")
    .eq("id", event.import_id)
    .single();

  if (importError) throw importError;

  const period = String(imported.data_period ?? "")
    .match(/^(\d{4}-\d{2}-\d{2})\s*~\s*(\d{4}-\d{2}-\d{2})$/);

  if (!period) return summary;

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
    return summary;
  }

  const ageDays = (
    new Date(today + "T00:00:00Z").getTime() -
    new Date(period[2] + "T00:00:00Z").getTime()
  ) / 86400000;

  if (
    !Number.isFinite(ageDays) ||
    ageDays < 0 ||
    ageDays > Number(config.max_data_age_days ?? 7)
  ) {
    return summary;
  }

  const { data: creator, error: creatorError } = await db
    .from("lark_creator_registry")
    .select("username, backstage_manager")
    .eq("creator_id", event.creator_id)
    .maybeSingle();

  if (creatorError) throw creatorError;

  if (
    !creator ||
    creator.backstage_manager !== event.backstage_manager
  ) {
    return summary;
  }

  const { data: latestImport, error: latestError } = await db
    .from("backstage_imports")
    .select("id")
    .eq("is_monthly_snapshot", false)
    .order("imported_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (latestError) throw latestError;
  if (!latestImport) return summary;

  const { data: current, error: currentError } = await db
    .from("backstage_creator_stats")
    .select("username, manager")
    .eq("import_id", latestImport.id)
    .eq("creator_id", event.creator_id)
    .maybeSingle();

  if (currentError) throw currentError;

  if (
    !current ||
    current.manager !== event.backstage_manager
  ) {
    return summary;
  }

  const recipients = await loadNewCreatorRecipients(
    event.backstage_manager
  );

  summary.recipients = recipients.length;

  if (!recipients.length) return summary;

  const generated = await generateNewCreatorMessage(
    {
      ...event,
      username: current.username,
    },
    config
  );

  if (!generated) return summary;

  for (const agent of recipients) {
    const dedupeKey = createHash("sha256")
      .update(JSON.stringify([
        "new_creator_alerts",
        event.id,
        agent.userId,
      ]))
      .digest("hex");

    const { error } = await db
      .from("lark_notification_queue")
      .insert({
        notification_type: "new_creator_alerts",
        recipient_type: "open_id",
        recipient_id: agent.openId,
        title: generated.title,
        message: generated.message,
        href: generated.href,
        dedupe_key: `new-creator:${dedupeKey}`,
        new_creator_event_id: event.id,
        new_creator_agent_user_id: agent.userId,
        new_creator_revision: generated.revision,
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
