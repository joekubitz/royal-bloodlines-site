import { NextResponse } from "next/server";
import { createAdminClient } from "@/app/supabase/admin";

export const dynamic = "force-dynamic";

function respond(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" }
  });
}

function uuid(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function score(value: unknown): value is number {
  return typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0;
}

function notes(value: unknown) {
  return value == null ||
    (typeof value === "string" && value.length <= 4000);
}

export async function POST(request: Request) {
  try {
    if (
      !["preview", "production"].includes(process.env.VERCEL_ENV ?? "") ||
      process.env.BATTLE_RESULTS_SAVE_ENABLED !== "true"
    ) {
      return respond({
        success: false,
        error: "Results saving is disabled."
      }, 403);
    }

    const token = request.headers.get("authorization")
      ?.match(/^Bearer\s+(\S+)$/i)?.[1];

    if (!token) {
      return respond({ success: false, error: "Unauthorized." }, 401);
    }

    const db = createAdminClient();
    const { data: { user }, error: authError } =
      await db.auth.getUser(token);

    if (authError || !user) {
      return respond({ success: false, error: "Unauthorized." }, 401);
    }

    const { data: role, error: roleError } = await db
      .from("user_roles")
      .select("role,status")
      .eq("user_id", user.id)
      .maybeSingle();

    if (roleError) throw roleError;

    if (
      role?.role !== "admin" ||
      role.status !== "active" ||
      (process.env.VERCEL_ENV === "preview" && user.id !== process.env.BATTLE_TEST_USER_ID)
    ) {
      return respond({
        success: false,
        error: "Test administrator access required."
      }, 403);
    }

    const body = await request.json().catch(() => null);

    if (
      !body ||
      !uuid(body.matchId) ||
      typeof body.expectedRevision !== "string" ||
      !/^[a-f0-9]{32}$/i.test(body.expectedRevision) ||
      !score(body.creatorOneScore) ||
      !score(body.creatorTwoScore) ||
      !notes(body.adminNotes) ||
      !Array.isArray(body.attendance) ||
      body.attendance.length !== 2
    ) {
      return respond({
        success: false,
        error: "Invalid results submission."
      }, 400);
    }

    const { data: revision, error: revisionError } = await db.rpc(
      "crownlink_battle_results_revision",
      { p_match_id: body.matchId }
    );

    if (revisionError) throw revisionError;

    if (!revision || revision !== body.expectedRevision) {
      return respond({
        success: false,
        error: "Battle changed. Refresh before submitting."
      }, 409);
    }

    const { data: match, error: matchError } = await db
      .from("crownlink_matches")
      .select("id,event_id,status,creator_one_id,creator_two_id,creator_one_score,creator_two_score")
      .eq("id", body.matchId)
      .maybeSingle();

    if (matchError) throw matchError;

    if (!match) {
      return respond({
        success: false,
        error: "Battle not found."
      }, 404);
    }

    if ((process.env.VERCEL_ENV === "preview" && match.event_id !== process.env.BATTLE_TEST_EVENT_ID)) {
      return respond({
        success: false,
        error: "Battle is outside the designated test event."
      }, 403);
    }


    const testCreators = new Set(
      (process.env.BATTLE_RESULTS_TEST_CREATOR_IDS ?? "")
        .split(",")
        .map(value => value.trim().toLowerCase())
        .filter(Boolean)
    );

    if (
      (process.env.VERCEL_ENV === "preview" && (testCreators.size !== 2 ||
      !testCreators.has(match.creator_one_id.toLowerCase()) ||
      !testCreators.has(match.creator_two_id.toLowerCase())))
    ) {
      return respond({
        success: false,
        error: "Saving requires two designated test creators."
      }, 403);
    }

    if (match.status !== "approved") {
      return respond({
        success: false,
        error: "Only approved battles can receive results."
      }, 409);
    }

    if (
      (match.creator_one_score != null &&
       match.creator_one_score !== body.creatorOneScore) ||
      (match.creator_two_score != null &&
       match.creator_two_score !== body.creatorTwoScore)
    ) {
      return respond({
        success: false,
        error: "Submission conflicts with imported tournament scores."
      }, 409);
    }

    const participants = new Set([
      match.creator_one_id.toLowerCase(),
      match.creator_two_id.toLowerCase()
    ]);

    const seen = new Set<string>();

    for (const row of body.attendance) {
      if (
        !row ||
        !uuid(row.creatorId) ||
        !participants.has(row.creatorId.toLowerCase()) ||
        seen.has(row.creatorId.toLowerCase()) ||
        !["unmarked", "attended", "no_show", "replacement"].includes(row.status) ||
        !notes(row.adminNotes)
      ) {
        return respond({
          success: false,
          error: "Invalid or duplicate attendance record."
        }, 400);
      }

      seen.add(row.creatorId.toLowerCase());

      if (row.status === "replacement") {
        if (
          typeof row.replacementName !== "string" ||
          !row.replacementName.trim() ||
          row.replacementName.length > 100 ||
          !score(row.replacementScore)
        ) {
          return respond({
            success: false,
            error: "Replacement name and valid score are required."
          }, 400);
        }

        if (row.replacementUserId != null) {
          if (
            !uuid(row.replacementUserId) ||
            participants.has(row.replacementUserId.toLowerCase())
          ) {
            return respond({
              success: false,
              error: "Invalid replacement account."
            }, 400);
          }

          const { data, error } =
            await db.auth.admin.getUserById(row.replacementUserId);

          if (error || !data.user) {
            return respond({
              success: false,
              error: "Replacement account could not be verified."
            }, 400);
          }
        }
      } else if (
        row.replacementUserId != null ||
        row.replacementScore != null ||
        (typeof row.replacementName === "string" &&
         row.replacementName.trim())
      ) {
        return respond({
          success: false,
          error: "Unexpected replacement information."
        }, 400);
      }
    }

    const { data: finalRevision, error: finalError } = await db.rpc(
      "crownlink_battle_results_revision",
      { p_match_id: match.id }
    );

    if (finalError) throw finalError;

    if (finalRevision !== revision) {
      return respond({
        success: false,
        error: "Battle changed during validation."
      }, 409);
    }


    const { data: saved, error: saveError } = await db.rpc(
      "crownlink_save_manual_results_v4",
      {
        p_actor_id: user.id,
        p_match_id: match.id,
        p_creator_one_score: body.creatorOneScore,
        p_creator_two_score: body.creatorTwoScore,
        p_admin_notes: body.adminNotes ?? "",
        p_attendance: body.attendance,
        p_expected_revision: body.expectedRevision
      }
    );

    if (saveError) {
      if (saveError.code === "40001") {
        return respond({
          success: false,
          error: "Battle changed. Refresh before saving."
        }, 409);
      }

      if (saveError.code === "42501") {
        return respond({
          success: false,
          error: "Administrator access required."
        }, 403);
      }

      if (saveError.code === "23514") {
        return respond({
          success: false,
          error: "Results conflict with existing scores."
        }, 409);
      }

      if (saveError.code === "P0002") {
        return respond({
          success: false,
          error: "Battle not found."
        }, 404);
      }

      throw saveError;
    }

    if (!saved?.success || !saved.revision) {
      throw new Error("Unexpected save response.");
    }

    return respond({
      success: true,
      validated: true,
      saved: true,
      dry_run: false,
      revision: saved.revision,
      enforcement: saved.enforcement,
      message: "Battle results and attendance saved."
    });

  } catch {
    return respond({
      success: false,
      error: "Unable to save battle results. Refresh before retrying."
    }, 500);
  }
}
