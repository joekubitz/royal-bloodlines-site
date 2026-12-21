import "server-only";

import { createAdminClient } from "@/app/supabase/admin";
import { archiveBackstageWorkspace } from "./backstage-workspace";
import { providerRequest } from "./execution";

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


export async function cleanupBackstageWorkspaces() {
  const db = createAdminClient();

  const { data: settings, error: settingsError } = await db
    .from("ai_assistant_settings")
    .select("backstage_cleanup_enabled,backstage_retention_confirmed")
    .eq("id", 1)
    .single();

  if (settingsError) throw settingsError;

  if (
    settings?.backstage_cleanup_enabled !== true ||
    settings?.backstage_retention_confirmed !== true
  ) {
    return { status: "cleanup_disabled" };
  }

  const cutoff = new Date(
    Date.now() - 24 * 60 * 60 * 1000
  ).toISOString();

  const { data: candidates, error } = await db
    .from("ai_assistant_tasks")
    .select("id,provider_workspace_id")
    .eq("task_type", "backstage_sync")
    .in("status", ["completed", "failed", "cancelled"])
    .eq("backstage_stage", "outcome_recorded")
    .not("provider_workspace_id", "is", null)
    .not("browser_closed_at", "is", null)
    .is("workspace_archived_at", null)
    .is("cleanup_error", null)
    .lt("completed_at", cutoff)
    .order("completed_at", { ascending: true })
    .limit(5);

  if (error) throw error;

  for (const candidate of candidates ?? []) {
    const { data: reviews, error: reviewError } = await db
      .from("ai_backstage_import_reviews")
      .select("id,status")
      .eq("task_id", candidate.id);

    if (reviewError) throw reviewError;

    if (
      (reviews ?? []).some(
        review => !["imported", "rejected", "expired"].includes(review.status)
      )
    ) {
      continue;
    }

    const workspaceId = candidate.provider_workspace_id;

    if (
      typeof workspaceId !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(workspaceId)
    ) {
      continue;
    }

    const { data: claimed, error: claimError } = await db
      .from("ai_assistant_tasks")
      .update({
        cleanup_error: "Workspace archive in progress"
      })
      .eq("id", candidate.id)
      .eq("provider_workspace_id", workspaceId)
      .in("status", ["completed", "failed", "cancelled"])
      .eq("backstage_stage", "outcome_recorded")
      .not("browser_closed_at", "is", null)
      .is("workspace_archived_at", null)
      .is("cleanup_error", null)
      .select("id")
      .maybeSingle();

    if (claimError) throw claimError;
    if (!claimed) continue;

    try {
      const workspace = await providerRequest(
        `v4/workspaces/${workspaceId}`
      );

      if (
        workspace.id !== workspaceId ||
        workspace.name !== `royals-backstage-${candidate.id}`
      ) {
        throw new Error("Workspace ownership verification failed");
      }

      if (workspace.archived !== true) {
        await archiveBackstageWorkspace(workspaceId);
      }

      const { error: trackingError } = await db
        .from("ai_assistant_tasks")
        .update({
          workspace_archived_at: new Date().toISOString(),
          cleanup_error: null
        })
        .eq("id", candidate.id)
        .eq("provider_workspace_id", workspaceId);

      if (trackingError) throw trackingError;

      return {
        status: "workspace_archived",
        taskId: candidate.id
      };

    } catch {
      await db
        .from("ai_assistant_tasks")
        .update({
          cleanup_error: "Workspace archive requires verification"
        })
        .eq("id", candidate.id)
        .is("workspace_archived_at", null);

      return {
        status: "workspace_cleanup_uncertain",
        taskId: candidate.id
      };
    }
  }

  return { status: "no_workspace_cleanup_candidates" };
}
