import "server-only";

import { createHash } from "node:crypto";
import { createAdminClient } from "@/app/supabase/admin";
import { generateDailyBattleSummary } from "./battle-summaries";

export async function processLarkDailyBattleSummaries() {
  const db = createAdminClient();

  const summary = {
    eligible: 0,
    queued: 0,
    skipped: 0,
    failed: 0,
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
    config.daily_battle_summary !== true ||
    config.agency_groups !== true
  ) {
    return summary;
  }

  const scheduledTime = String(
    config.daily_summary_time ?? "09:00"
  );

  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(scheduledTime)) {
    throw new Error("Invalid daily summary delivery time.");
  }

  const now = new Date();

  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Chicago",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .filter(part => part.type !== "literal")
      .map(part => [part.type, part.value])
  );

  const summaryDate =
    `${parts.year}-${parts.month}-${parts.day}`;

  const localTime = `${parts.hour}:${parts.minute}`;

  if (localTime < scheduledTime) {
    return summary;
  }

  const { data: groups, error: groupError } = await db
    .from("lark_battle_group_directory")
    .select("chat_id, agency_id, agency_name");

  if (groupError) throw groupError;
  if (!groups?.length) return summary;

  const { data: existing, error: existingError } = await db
    .from("lark_notification_queue")
    .select("recipient_id, battle_agency_id")
    .eq("notification_type", "battle_scheduling")
    .eq("battle_notification_kind", "daily_summary")
    .eq("battle_summary_date", summaryDate);

  if (existingError) throw existingError;

  const alreadyQueued = new Set(
    (existing ?? []).map(row =>
      `${row.battle_agency_id}:${row.recipient_id}`
    )
  );

  const cachedSummaries = new Map<
    string,
    Awaited<ReturnType<typeof generateDailyBattleSummary>>
  >();

  for (const group of groups) {
    const recipientKey =
      `${group.agency_id}:${group.chat_id}`;

    if (alreadyQueued.has(recipientKey)) {
      summary.skipped++;
      continue;
    }

    try {
      if (!cachedSummaries.has(group.agency_id)) {
        const generated = await generateDailyBattleSummary(
          group.agency_id,
          summaryDate
        );

        cachedSummaries.set(
          group.agency_id,
          generated
        );
      }

      const generated = cachedSummaries.get(
        group.agency_id
      );

      if (!generated) {
        summary.skipped++;
        continue;
      }

      summary.eligible++;

      const messageBytes = Buffer.byteLength(
        generated.title + "\n\n" + generated.message,
        "utf8"
      );

      if (messageBytes > 12000) {
        summary.failed++;

        console.error(
          "LARK DAILY SUMMARY EXCEEDS SIZE LIMIT:",
          group.agency_id
        );

        continue;
      }

      const dedupeKey = createHash("sha256")
        .update(JSON.stringify([
          "daily_battle_summary",
          group.agency_id,
          group.chat_id,
          summaryDate,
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
          dedupe_key: `battle-summary:${dedupeKey}`,
          battle_agency_id: group.agency_id,
          battle_notification_kind: "daily_summary",
          battle_summary_date: summaryDate,
          battle_revision: generated.revision,
          status: "pending",
        });

      if (error?.code === "23505") {
        summary.skipped++;
        continue;
      }

      if (error) throw error;

      alreadyQueued.add(recipientKey);
      summary.queued++;

    } catch (error) {
      summary.failed++;

      console.error(
        "LARK DAILY BATTLE SUMMARY ERROR:",
        group.agency_id,
        error
      );
    }
  }

  return summary;
}
