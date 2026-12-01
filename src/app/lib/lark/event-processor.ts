import { queueLarkPublishedSchedule } from "./published-schedule-delivery";
import "server-only";

import { createAdminClient } from "@/app/supabase/admin";
import { queueLarkEventAnnouncement } from "./event-delivery";

export async function processLarkEventAnnouncements() {
  const db = createAdminClient();

  const summary = {
    recovered: 0,
    claimed: 0,
    processed: 0,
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
  if (!settings.enabled) return summary;

  const { data: recovered, error: recoveryError } =
    await db.rpc("recover_lark_event_announcements");

  if (recoveryError) throw recoveryError;

  summary.recovered = Number(recovered ?? 0);

  const { data: announcements, error: claimError } =
    await db.rpc("claim_lark_event_announcements", {
      p_limit: 3,
    });

  if (claimError) throw claimError;

  summary.claimed = announcements?.length ?? 0;

  for (const announcement of announcements ?? []) {
    try {
      let result;

      switch (announcement.announcement_kind) {
        case "new_event":
          result = await queueLarkEventAnnouncement(
            announcement.id
          );
          break;

        case "published_schedule":
          result = await queueLarkPublishedSchedule(
            announcement.id
          );
          break;

        default:
          throw new Error("Unsupported announcement type.");
      }

      const processed =
        result.queued > 0 || result.skipped > 0;

      const { error: updateError } = await db
        .from("lark_event_announcements")
        .update({
          status: processed ? "processed" : "skipped",
          processed_at: new Date().toISOString(),
          processing_started_at: null,
          last_error: null,
        })
        .eq("id", announcement.id)
        .eq("status", "processing")
        .eq("attempts", announcement.attempts);

      if (updateError) throw updateError;

      summary.queued += result.queued;

      if (processed) {
        summary.processed++;
      } else {
        summary.skipped++;
      }

    } catch (error) {
      summary.failed++;

      const exhausted =
        announcement.attempts >= announcement.max_attempts;

      const { error: retryError } = await db
        .from("lark_event_announcements")
        .update({
          status: exhausted ? "failed" : "pending",
          processing_started_at: null,
          next_attempt_at: new Date(
            Date.now() +
            announcement.attempts * 5 * 60 * 1000
          ).toISOString(),
          last_error: "Event announcement processing failed.",
        })
        .eq("id", announcement.id)
        .eq("status", "processing")
        .eq("attempts", announcement.attempts);

      if (retryError) {
        console.error(
          "LARK EVENT ANNOUNCEMENT RETRY ERROR:",
          retryError
        );
      }

      console.error(
        "LARK EVENT ANNOUNCEMENT PROCESSING ERROR:",
        announcement.id,
        error
      );
    }
  }

  return summary;
}
