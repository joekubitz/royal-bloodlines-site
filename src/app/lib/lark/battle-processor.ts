import "server-only";

import { createAdminClient } from "@/app/supabase/admin";
import { queueLarkBattleNotification } from "./battle-delivery";
import type { BattleNotificationKind } from "./battle-messages";

export async function processLarkBattleChanges() {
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
    .select("enabled")
    .eq("feature_key", "battle_scheduling")
    .single();

  if (settingsError) throw settingsError;
  if (!settings.enabled) return summary;

  const { data: recovered, error: recoveryError } =
    await db.rpc("recover_lark_battle_changes");

  if (recoveryError) throw recoveryError;

  summary.recovered = Number(recovered ?? 0);

  const { data: changes, error: claimError } =
    await db.rpc("claim_lark_battle_changes", {
      p_limit: 5,
    });

  if (claimError) throw claimError;

  summary.claimed = changes?.length ?? 0;

  for (const change of changes ?? []) {
    try {
      const result = await queueLarkBattleNotification({
        matchId: change.match_id,
        kind: change.change_type as BattleNotificationKind,
        changeId: change.id,
      });

      const processed =
        result.queued > 0 || result.skipped > 0;

      const { error: updateError } = await db
        .from("lark_battle_changes")
        .update({
          status: processed ? "processed" : "skipped",
          processed_at: new Date().toISOString(),
          processing_started_at: null,
          last_error: null,
        })
        .eq("id", change.id)
        .eq("status", "processing")
        .eq("attempts", change.attempts);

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
        change.attempts >= change.max_attempts;

      const nextAttempt = new Date(
        Date.now() + change.attempts * 5 * 60 * 1000
      ).toISOString();

      const { error: retryError } = await db
        .from("lark_battle_changes")
        .update({
          status: exhausted ? "failed" : "pending",
          processing_started_at: null,
          next_attempt_at: nextAttempt,
          last_error: "Battle notification processing failed.",
        })
        .eq("id", change.id)
        .eq("status", "processing")
        .eq("attempts", change.attempts);

      if (retryError) {
        console.error(
          "LARK BATTLE RETRY ERROR:",
          retryError
        );
      }

      console.error(
        "LARK BATTLE PROCESSING ERROR:",
        change.id,
        error
      );
    }
  }

  return summary;
}
