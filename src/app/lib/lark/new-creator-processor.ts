import "server-only";

import { createAdminClient } from "@/app/supabase/admin";
import { processNewCreatorImports } from "./new-creator-imports";
import { queueNewCreatorEvent } from "./new-creator-delivery";

export async function processLarkNewCreatorAlerts() {
  const db = createAdminClient();

  const summary = {
    importsProcessed: 0,
    creatorsScanned: 0,
    newCreators: 0,
    managerTransfers: 0,
    importFailures: 0,
    recovered: 0,
    claimed: 0,
    queued: 0,
    skipped: 0,
    failed: 0,
  };

  const { data: settings, error: settingsError } =
    await db
      .from("lark_integration_settings")
      .select("enabled, configuration")
      .eq("feature_key", "new_creator_alerts")
      .single();

  if (settingsError) throw settingsError;

  if (!settings.enabled) return summary;

  const imports = await processNewCreatorImports();

  summary.importsProcessed = imports.importsProcessed;
  summary.creatorsScanned = imports.creatorsScanned;
  summary.newCreators = imports.newCreators;
  summary.managerTransfers = imports.managerTransfers;
  summary.importFailures = imports.failed;

  const { data: recovered, error: recoveryError } =
    await db.rpc("recover_lark_new_creator_events");

  if (recoveryError) throw recoveryError;

  summary.recovered = Number(recovered ?? 0);

  const { data: events, error: claimError } =
    await db.rpc("claim_lark_new_creator_events", {
      p_limit: 5,
    });

  if (claimError) throw claimError;

  summary.claimed = events?.length ?? 0;

  for (const event of events ?? []) {
    try {
      const result = await queueNewCreatorEvent(
        event.id
      );

      const { count, error: countError } = await db
        .from("lark_notification_queue")
        .select("id", {
          count: "exact",
          head: true,
        })
        .eq("notification_type", "new_creator_alerts")
        .eq("new_creator_event_id", event.id)
        .in("status", ["pending", "processing", "sent"]);

      if (countError) throw countError;

      const processed = (count ?? 0) > 0;

      const { error: updateError } = await db
        .from("lark_new_creator_events")
        .update({
          status: processed ? "processed" : "skipped",
          processing_started_at: null,
          processed_at: new Date().toISOString(),
          last_error: processed
            ? null
            : "No eligible notification recipients or event excluded by settings.",
        })
        .eq("id", event.id)
        .eq("status", "processing")
        .eq("attempts", event.attempts);

      if (updateError) throw updateError;

      summary.queued += result.queued;

      if (!processed) summary.skipped++;

    } catch (error) {
      summary.failed++;

      const exhausted = event.attempts >= 3;

      const { error: retryError } = await db
        .from("lark_new_creator_events")
        .update({
          status: exhausted ? "failed" : "pending",
          processing_started_at: null,
          next_attempt_at: new Date(
            Date.now() +
            event.attempts * 5 * 60000
          ).toISOString(),
          last_error: "Creator notification processing failed.",
        })
        .eq("id", event.id)
        .eq("status", "processing")
        .eq("attempts", event.attempts);

      if (retryError) throw retryError;

      console.error(
        "LARK NEW CREATOR PROCESSING ERROR:",
        event.id,
        error
      );
    }
  }

  return summary;
}
