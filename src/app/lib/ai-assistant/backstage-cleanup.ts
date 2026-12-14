import "server-only";

import { createAdminClient } from "@/app/supabase/admin";

export async function cleanupBackstageReports() {
  const db = createAdminClient();

  const { data: candidates, error } = await db.rpc(
    "ai_backstage_cleanup_candidates"
  );

  if (error) throw error;

  if (!candidates?.length) {
    return { status: "no_cleanup_candidates" };
  }

  const candidate = candidates[0];

  const expectedPath =
    `${candidate.task_id}/${candidate.review_id}.xlsx`;

  if (candidate.storage_path !== expectedPath) {
    throw new Error("Invalid cleanup path");
  }

  const now = new Date().toISOString();

  const cutoff = new Date(
    Date.now() - 60 * 60 * 1000
  ).toISOString();

  const { data: claimed, error: claimError } = await db
    .from("ai_backstage_import_reviews")
    .update({
      cleanup_attempted_at: now,
      cleanup_error: null
    })
    .eq("id", candidate.review_id)
    .eq("task_id", candidate.task_id)
    .eq("storage_path", expectedPath)
    .in("status", ["imported", "rejected", "expired"])
    .is("storage_deleted_at", null)
    .or(
      `cleanup_attempted_at.is.null,cleanup_attempted_at.lt.${cutoff}`
    )
    .select("id")
    .maybeSingle();

  if (claimError) throw claimError;

  if (!claimed) {
    return { status: "already_claimed" };
  }

  const { data: settings, error: settingsError } = await db
    .from("ai_assistant_settings")
    .select(
      "backstage_cleanup_enabled,backstage_retention_confirmed"
    )
    .eq("id", 1)
    .single();

  if (
    settingsError ||
    settings?.backstage_cleanup_enabled !== true ||
    settings?.backstage_retention_confirmed !== true
  ) {
    return { status: "cleanup_disabled" };
  }

  try {
    const { error: removeError } = await db.storage
      .from("ai-backstage-reports")
      .remove([expectedPath]);

    if (removeError) throw removeError;

    const { data: remaining, error: listError } =
      await db.storage
        .from("ai-backstage-reports")
        .list(candidate.task_id, {
          search: `${candidate.review_id}.xlsx`,
          limit: 100
        });

    if (
      listError ||
      !remaining ||
      remaining.some(
        file => file.name === `${candidate.review_id}.xlsx`
      )
    ) {
      throw new Error("Spreadsheet deletion unconfirmed");
    }

    const { error: trackingError } = await db
      .from("ai_backstage_import_reviews")
      .update({
        storage_deleted_at: new Date().toISOString(),
        cleanup_error: null
      })
      .eq("id", candidate.review_id)
      .eq("cleanup_attempted_at", now);

    if (trackingError) throw trackingError;

    return {
      status: "deleted",
      reviewId: candidate.review_id
    };

  } catch {
    await db
      .from("ai_backstage_import_reviews")
      .update({
        cleanup_error:
          "Spreadsheet cleanup could not be confirmed."
      })
      .eq("id", candidate.review_id)
      .eq("cleanup_attempted_at", now);

    return {
      status: "cleanup_uncertain",
      reviewId: candidate.review_id
    };
  }
}
