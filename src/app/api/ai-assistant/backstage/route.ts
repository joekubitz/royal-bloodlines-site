import { requestBackstageCancellation } from "@/app/lib/ai-assistant/backstage-cancellation";
import { NextResponse } from "next/server";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";
import {
  loadVerifiedBackstageReport,
  compareLatestImport
} from "@/app/lib/ai-assistant/backstage-staging";
import {
  refreshChallengesAfterImport
} from "@/lib/agent-challenges/refresh";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function authorize() {
  const supabase = await createClient();

  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: role, error } = await supabase
    .from("user_roles")
    .select("role,status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (
    error ||
    role?.role !== "admin" ||
    role?.status !== "active"
  ) return null;

  return user;
}

function fail(message: string, status = 400) {
  return NextResponse.json(
    { error: message },
    { status }
  );
}

export async function GET() {
  const user = await authorize();

  if (!user) return fail("Admin access required", 403);

  const db = createAdminClient();

  const [reviews, settings] = await Promise.all([
    db
      .from("ai_backstage_import_reviews")
      .select(`
        id,task_id,data_period,total_records,
        eligible_records,excluded_records,
        total_diamonds,warnings,status,
        original_filename,file_size_bytes,
        created_at,expires_at,reviewed_at,
        processed_at,import_id,error_message,
        challenge_refresh,notification_status,
          approval_mode,publishing_decision,decision_reason,
          storage_deleted_at,cleanup_error
      `)
      .order("created_at", { ascending: false })
      .limit(100),

    db
      .from("ai_assistant_settings")
      .select(`
        backstage_import_enabled,
        backstage_access_authorized,
        daily_automation_enabled,
        backstage_auto_publish,
        backstage_cleanup_enabled,
        backstage_retention_confirmed,
        backstage_profile_configured,
        backstage_network_policy_configured,
        backstage_file_download_configured,
        require_admin_approval
      `)
      .eq("id", 1)
      .single()
  ]);

  if (reviews.error || settings.error) {
    return fail("Unable to load Backstage reviews", 500);
  }

  const { data: executions, error: executionError } = await db
    .from("ai_assistant_tasks")
    .select(`
      id,title,status,backstage_stage,backstage_outcome,
      scheduled_for,started_at,completed_at,
      total_cost_usd,actual_cost_usd,
      notification_status,browser_closed_at,
      backstage_import_id
    `)
    .eq("task_type", "backstage_sync")
    .order("created_at", { ascending: false })
    .limit(30);

  if (executionError) {
    return fail("Unable to load execution history", 500);
  }

  return NextResponse.json({
    executions: executions ?? [],
    reviews: reviews.data ?? [],
    settings: settings.data
  });
}

export async function POST(request: Request) {
  const user = await authorize();

  if (!user) return fail("Admin access required", 403);

  const origin = request.headers.get("origin");

  if (
    origin !== "https://www.royalsbloodline.com" &&
    origin !== "https://royalsbloodline.com"
  ) {
    return fail("Invalid request origin", 403);
  }

  const db = createAdminClient();

  try {
    const raw = await request.text();

    if (raw.length > 4000) {
      return fail("Request too large", 413);
    }

    const body = JSON.parse(raw);

    if (!body || typeof body !== "object") {
      return fail("Invalid request");
    }

    const action = body.action;

    if (action === "run_now") {
      if (body.confirm !== true) {
        return fail("Explicit confirmation required");
      }

      const { data, error } = await db.rpc(
        "ai_backstage_run_now",
        { p_admin_id: user.id }
      );

      if (error) {
        console.error("Manual Backstage queue failed", {
          code: error.code
        });

        return fail("Unable to queue Backstage execution", 500);
      }

      if (data?.status !== "queued") {
        const messages: Record<string, string> = {
          unauthorized: "Active administrator access required.",
          not_ready: "Backstage automation is disabled or not ready.",
          schedule_missing: "Backstage schedule is unavailable.",
          invalid_schedule: "Backstage schedule configuration is invalid.",
          blocked: "Another assignment is pending, active, or requires review."
        };

        return fail(
          messages[data?.status] ||
          "Backstage execution could not be queued.",
          409
        );
      }

      return NextResponse.json({
        success: true,
        result: data
      });
    }

    if (action === "emergency_pause") {
      if (body.confirm !== true) {
        return fail("Explicit confirmation required");
      }

      const { data, error } = await db.rpc(
        "ai_backstage_emergency_pause"
      );

      if (error || data?.paused !== true) {
        return fail("Emergency pause could not be confirmed", 500);
      }

      const cancellation =
        await requestBackstageCancellation().catch(() => ({
          status: "cancellation_uncertain"
        }));

      return NextResponse.json({
        success: true,
        result: data,
        cancellation
      });
    }

    const reviewId = String(body.reviewId ?? "");

    if (!/^[0-9a-f-]{36}$/i.test(reviewId)) {
      return fail("Invalid review ID");
    }

    if (!["approve", "reject", "import"].includes(action)) {
      return fail("Unsupported action");
    }

    const { data: review, error } = await db
      .from("ai_backstage_import_reviews")
      .select("*")
      .eq("id", reviewId)
      .single();

    if (error || !review) {
      return fail("Review not found", 404);
    }

    if (action === "reject") {
      const { data, error: updateError } = await db
        .from("ai_backstage_import_reviews")
        .update({
          status: "rejected",
          reviewed_by: user.id,
          reviewed_at: new Date().toISOString(),
          processed_at: new Date().toISOString()
        })
        .eq("id", reviewId)
        .eq("status", "pending")
        .select("id")
        .maybeSingle();

      if (updateError || !data) {
        return fail("Review is no longer pending", 409);
      }

      return NextResponse.json({
        success: true,
        status: "rejected"
      });
    }

    if (
      !review.expires_at ||
      Date.parse(review.expires_at) <= Date.now()
    ) {
      return fail("Report review has expired", 409);
    }

    if (action === "approve") {
      if (body.confirm !== true) {
        return fail("Explicit approval required");
      }

      const { data, error: approvalError } = await db
        .from("ai_backstage_import_reviews")
        .update({
          status: "approved",
          reviewed_by: user.id,
          reviewed_at: new Date().toISOString()
        })
        .eq("id", reviewId)
        .eq("status", "pending")
        .gt("expires_at", new Date().toISOString())
        .select("id")
        .maybeSingle();

      if (approvalError || !data) {
        return fail("Review could not be approved", 409);
      }

      return NextResponse.json({
        success: true,
        status: "approved"
      });
    }

    if (body.confirm !== true) {
      return fail("Explicit import confirmation required");
    }

    const { data: settings, error: settingsError } =
      await db
        .from("ai_assistant_settings")
        .select("backstage_import_enabled")
        .eq("id", 1)
        .single();

    if (
      settingsError ||
      !settings?.backstage_import_enabled
    ) {
      return fail("AI Backstage imports are disabled", 409);
    }

    if (
      review.status !== "approved" ||
      review.reviewed_by !== user.id
    ) {
      return fail(
        "The approving administrator must confirm the import",
        403
      );
    }

    const verified =
      await loadVerifiedBackstageReport(reviewId);

    const report = verified.report;

    const comparison =
      await compareLatestImport(report);

    if (
      comparison.previousImportId !==
      verified.review.previous_import_id
    ) {
      return fail(
        "Analytics changed after review. A new review is required.",
        409
      );
    }

    if (comparison.identical) {
      return fail("Report is already imported", 409);
    }

    const { data: result, error: importError } =
      await db.rpc("ai_backstage_commit_import", {
        p_task_id: verified.review.task_id,
        p_review_id: reviewId,
        p_data_period: report.dataPeriod,
        p_fingerprint: report.fingerprint,
        p_rows: report.rows,
        p_expected_count: report.eligibleRecords,
        p_expected_diamonds: report.totalDiamonds
      });

    if (importError) {
      console.error("AI Backstage commit failed", importError.code);

      return fail(
        "Import could not be committed. Review the assignment before retrying.",
        409
      );
    }

    if (
      result?.status !== "imported" ||
      result?.verified !== true ||
      !result?.import_id
    ) {
      return NextResponse.json({
        success: false,
        result,
        message: "No new import was committed"
      });
    }

    let challengeRefresh = {
      refreshed: 0,
      failed: 0,
      skipped: true
    };

    try {
      challengeRefresh =
        await refreshChallengesAfterImport(
          result.import_id,
          report.dataPeriod
        );
    } catch {
      challengeRefresh = {
        refreshed: 0,
        failed: 1,
        skipped: false
      };
    }

    const { error: trackingError } = await db
      .from("ai_backstage_import_reviews")
      .update({
        processed_at: new Date().toISOString(),
        challenge_refresh: challengeRefresh
      })
      .eq("id", reviewId);

    return NextResponse.json({
      success: true,
      result,
      challengeRefresh,
      trackingUpdated: !trackingError
    });

  } catch (error) {
    console.error(
      "Backstage review request failed",
      error instanceof Error ? error.name : "UnknownError"
    );

    return fail(
      "Backstage request failed. No automatic retry will be attempted.",
      500
    );
  }
}
