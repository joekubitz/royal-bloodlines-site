import { NextResponse } from "next/server";
import { createRequestClient } from "@/app/supabase/request";
import { createAdminClient } from "@/app/supabase/admin";
import { syncAttendanceEnforcement } from "@/app/lib/crownlink/syncAttendanceEnforcement";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type AttendanceStatus =
  | "unmarked"
  | "attended"
  | "no_show"
  | "replacement";

type AttendanceInput = {
  creatorId: string;
  status: AttendanceStatus;
  replacementUserId?: string | null;
  replacementName?: string | null;
  adminNotes?: string | null;
};

type ResultsBody = {
  matchId: string;
  creatorOne: AttendanceInput;
  creatorTwo: AttendanceInput;
  creatorOneScore?: number | null;
  creatorTwoScore?: number | null;
  adminNotes?: string | null;
};

function cleanOptionalText(value: unknown) {
  const text = String(value ?? "").trim();
  return text || null;
}

function normalizeScore(value: unknown) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

  const numberValue = Number(value);

  if (
    !Number.isFinite(numberValue) ||
    numberValue < 0
  ) {
    throw new Error(
      "Scores must be valid positive numbers."
    );
  }

  return Math.round(numberValue);
}

function validateAttendance(
  attendance: AttendanceInput,
  expectedCreatorId: string
) {
  const allowedStatuses: AttendanceStatus[] = [
    "unmarked",
    "attended",
    "no_show",
    "replacement",
  ];

  if (
    !attendance ||
    attendance.creatorId !== expectedCreatorId
  ) {
    throw new Error(
      "Attendance creator does not match this battle."
    );
  }

  if (
    !allowedStatuses.includes(attendance.status)
  ) {
    throw new Error(
      "Invalid attendance status."
    );
  }

  if (
    attendance.status === "replacement" &&
    !cleanOptionalText(
      attendance.replacementUserId
    ) &&
    !cleanOptionalText(
      attendance.replacementName
    )
  ) {
    throw new Error(
      "Enter who replaced the creator."
    );
  }
}

/*
 * SAVE RESULTS + ATTENDANCE
 */
export async function POST(request: Request) {
  if (request.headers.has("authorization")) {
    return NextResponse.json(
      {
        success: false,
        error: "Mobile result changes are not enabled."
      },
      { status: 403 }
    );
  }

  if (process.env.VERCEL_ENV !== "production") {
    return NextResponse.json(
      {
        success: false,
        error: "Battle result changes are locked outside production."
      },
      { status: 403 }
    );
  }

  try {
    const supabase = await createRequestClient(request);

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        {
          error: "Not authenticated.",
        },
        {
          status: 401,
        }
      );
    }

    const {
      data: userRole,
    } = await supabase
      .from("user_roles")
      .select("role, status")
      .eq("user_id", user.id)
      .single();

    if (
      !userRole ||
      userRole.role !== "admin" ||
      userRole.status !== "active"
    ) {
      return NextResponse.json(
        {
          error:
            "Admin access required.",
        },
        {
          status: 403,
        }
      );
    }

    const body =
      (await request.json()) as ResultsBody;

    const matchId = String(
      body.matchId || ""
    ).trim();

    if (!matchId) {
      return NextResponse.json(
        {
          error:
            "Match ID is required.",
        },
        {
          status: 400,
        }
      );
    }

    const adminSupabase =
      createAdminClient();

    /*
     * LOAD MATCH
     */
    const {
      data: match,
      error: matchError,
    } = await adminSupabase
      .from("crownlink_matches")
      .select(`
        id,
        event_id,
        creator_one_id,
        creator_two_id,
        status
      `)
      .eq("id", matchId)
      .single();

    if (
      matchError ||
      !match
    ) {
      return NextResponse.json(
        {
          error:
            "Match not found.",
        },
        {
          status: 404,
        }
      );
    }

    if (
      match.status !== "approved"
    ) {
      return NextResponse.json(
        {
          error:
            "Results can only be recorded for approved matches.",
        },
        {
          status: 400,
        }
      );
    }

    if (
      !body.creatorOne ||
      !body.creatorTwo
    ) {
      return NextResponse.json(
        {
          error:
            "Attendance is required for both creators.",
        },
        {
          status: 400,
        }
      );
    }

    /*
     * VALIDATE ATTENDANCE
     */
    try {
      validateAttendance(
        body.creatorOne,
        match.creator_one_id
      );

      validateAttendance(
        body.creatorTwo,
        match.creator_two_id
      );
    } catch (error) {
      return NextResponse.json(
        {
          error:
            error instanceof Error
              ? error.message
              : "Invalid attendance information.",
        },
        {
          status: 400,
        }
      );
    }

    /*
     * VALIDATE SCORES
     */
    let creatorOneScore:
      | number
      | null;

    let creatorTwoScore:
      | number
      | null;

    try {
      creatorOneScore =
        normalizeScore(
          body.creatorOneScore
        );

      creatorTwoScore =
        normalizeScore(
          body.creatorTwoScore
        );
    } catch (error) {
      return NextResponse.json(
        {
          error:
            error instanceof Error
              ? error.message
              : "Invalid battle score.",
        },
        {
          status: 400,
        }
      );
    }

    const now =
      new Date().toISOString();

    /*
     * SAVE ATTENDANCE
     */
    const attendanceRows = [
      {
        match_id:
          match.id,

        creator_id:
          match.creator_one_id,

        status:
          body.creatorOne.status,

        replacement_user_id:
          body.creatorOne.status ===
          "replacement"
            ? cleanOptionalText(
                body.creatorOne
                  .replacementUserId
              )
            : null,

        replacement_name:
          body.creatorOne.status ===
          "replacement"
            ? cleanOptionalText(
                body.creatorOne
                  .replacementName
              )
            : null,

        admin_notes:
          cleanOptionalText(
            body.creatorOne
              .adminNotes
          ),

        updated_by:
          user.id,

        updated_at:
          now,
      },

      {
        match_id:
          match.id,

        creator_id:
          match.creator_two_id,

        status:
          body.creatorTwo.status,

        replacement_user_id:
          body.creatorTwo.status ===
          "replacement"
            ? cleanOptionalText(
                body.creatorTwo
                  .replacementUserId
              )
            : null,

        replacement_name:
          body.creatorTwo.status ===
          "replacement"
            ? cleanOptionalText(
                body.creatorTwo
                  .replacementName
              )
            : null,

        admin_notes:
          cleanOptionalText(
            body.creatorTwo
              .adminNotes
          ),

        updated_by:
          user.id,

        updated_at:
          now,
      },
    ];

    const {
      error: attendanceError,
    } = await adminSupabase
      .from(
        "crownlink_match_attendance"
      )
      .upsert(
        attendanceRows,
        {
          onConflict:
            "match_id,creator_id",
        }
      );

    if (attendanceError) {
      return NextResponse.json(
        {
          error:
            attendanceError.message,
        },
        {
          status: 500,
        }
      );
    }

    /*
     * SAVE BATTLE RESULTS
     */
    const {
      error: resultsError,
    } = await adminSupabase
      .from(
        "crownlink_match_results"
      )
      .upsert(
        {
          match_id:
            match.id,

          creator_one_score:
            creatorOneScore,

          creator_two_score:
            creatorTwoScore,

          admin_notes:
            cleanOptionalText(
              body.adminNotes
            ),

          updated_by:
            user.id,

          updated_at:
            now,
        },
        {
          onConflict:
            "match_id",
        }
      );

    if (resultsError) {
      return NextResponse.json(
        {
          error:
            resultsError.message,
        },
        {
          status: 500,
        }
      );
    }

    /*
     * SYNCHRONIZE ATTENDANCE ENFORCEMENT
     *
     * This recalculates both creators
     * from their actual attendance
     * history.
     *
     * No Show:
     *   1 = warning
     *   2 = final warning
     *   3 = 30-day signup suspension
     *
     * Replacement:
     *   tracked separately and does
     *   NOT count as a no-show strike.
     *
     * Because this recalculates instead
     * of blindly incrementing, correcting
     * a mistaken attendance status later
     * also corrects enforcement.
     */
    let creatorOneEnforcement;
    let creatorTwoEnforcement;

    try {
      [
        creatorOneEnforcement,
        creatorTwoEnforcement,
      ] = await Promise.all([
        syncAttendanceEnforcement(
          match.creator_one_id
        ),

        syncAttendanceEnforcement(
          match.creator_two_id
        ),
      ]);
    } catch (enforcementError) {
      console.error(
        "ATTENDANCE ENFORCEMENT SYNC ERROR:",
        enforcementError
      );

      /*
       * Attendance/results have already
       * saved successfully.
       *
       * Return an explicit error so the
       * admin knows enforcement needs
       * attention instead of silently
       * leaving it out of sync.
       */
      return NextResponse.json(
        {
          error:
            enforcementError instanceof Error
              ? `Battle results were saved, but attendance enforcement could not be updated: ${enforcementError.message}`
              : "Battle results were saved, but attendance enforcement could not be updated.",
        },
        {
          status: 500,
        }
      );
    }

    /*
     * RETURN ENFORCEMENT INFORMATION
     *
     * We can use this in the UI later
     * for immediate admin warnings.
     */
    return NextResponse.json({
      success: true,

      matchId:
        match.id,

      eventId:
        match.event_id,

      enforcement: {
        creatorOne:
          creatorOneEnforcement,

        creatorTwo:
          creatorTwoEnforcement,
      },

      message:
        "Battle results and attendance saved.",
    });
  } catch (error) {
    console.error(
      "BLOODLINE ARENA MATCH RESULTS ERROR:",
      error
    );

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unexpected server error.",
      },
      {
        status: 500,
      }
    );
  }
}

/*
 * LOAD EXISTING RESULTS
 */
export async function GET(request: Request) {
  try {
    const supabase = await createRequestClient(request);

    const {
      data: { user },
    } = await supabase.auth.getUser(
      request.headers.get("authorization")
        ?.match(/^Bearer\s+(\S+)$/i)?.[1]
    );

    if (!user) {
      return NextResponse.json(
        {
          error:
            "Not authenticated.",
        },
        {
          status: 401,
        }
      );
    }

    const {
      data: userRole,
    } = await supabase
      .from("user_roles")
      .select("role, status")
      .eq("user_id", user.id)
      .single();

    if (
      !userRole ||
      userRole.role !== "admin" ||
      userRole.status !== "active"
    ) {
      return NextResponse.json(
        {
          error:
            "Admin access required.",
        },
        {
          status: 403,
        }
      );
    }

    const {
      searchParams,
    } = new URL(
      request.url
    );

    const matchId = String(
      searchParams.get(
        "matchId"
      ) || ""
    ).trim();

    if (!matchId) {
      return NextResponse.json(
        {
          error:
            "Match ID is required.",
        },
        {
          status: 400,
        }
      );
    }

    const adminSupabase =
      createAdminClient();

    const {
      data: initialRevision,
      error: initialRevisionError,
    } = await adminSupabase.rpc(
      "crownlink_battle_results_revision",
      { p_match_id: matchId }
    );

    if (initialRevisionError) {
      throw initialRevisionError;
    }

    const {
      data: match,
      error: matchError,
    } = await adminSupabase
      .from("crownlink_matches")
      .select(`
        id,
        event_id,
        status,
        creator_one_id,
        creator_two_id,
        creator_one_score,
        creator_two_score
      `)
      .eq("id", matchId)
      .single();

    if (
      matchError ||
      !match
    ) {
      return NextResponse.json(
        {
          error:
            "Match not found.",
        },
        {
          status: 404,
        }
      );
    }

    const {
      data: attendance,
      error: attendanceError,
    } = await adminSupabase
      .from(
        "crownlink_match_attendance"
      )
      .select(`
        id,
        match_id,
        creator_id,
        status,
        replacement_user_id,
        replacement_name,
        replacement_score,
        admin_notes,
        updated_by,
        updated_at
      `)
      .eq(
        "match_id",
        matchId
      );

    if (attendanceError) {
      return NextResponse.json(
        {
          error:
            attendanceError.message,
        },
        {
          status: 500,
        }
      );
    }

    const {
      data: results,
      error: resultsError,
    } = await adminSupabase
      .from(
        "crownlink_match_results"
      )
      .select(`
        id,
        match_id,
        creator_one_score,
        creator_two_score,
        score_screenshot_url,
        admin_notes,
        updated_by,
        updated_at
      `)
      .eq(
        "match_id",
        matchId
      )
      .maybeSingle();

    if (resultsError) {
      return NextResponse.json(
        {
          error:
            resultsError.message,
        },
        {
          status: 500,
        }
      );
    }

    /*
     * Also return current enforcement
     * records so the admin result screen
     * can eventually display strikes
     * immediately.
     */
    const {
      data: enforcementRows,
      error: enforcementError,
    } = await adminSupabase
      .from(
        "crownlink_attendance_enforcement"
      )
      .select(`
        user_id,
        active_strikes,
        lifetime_no_shows,
        lifetime_replacements,
        signup_suspended,
        suspended_at,
        suspended_until,
        prior_suspensions,
        last_no_show_at,
        last_replacement_at
      `)
      .in(
        "user_id",
        [
          match.creator_one_id,
          match.creator_two_id,
        ]
      );

    if (enforcementError) {
      console.error(
        "MATCH RESULTS ENFORCEMENT LOAD ERROR:",
        enforcementError
      );
    }

    const {
      data: finalRevision,
      error: revisionError,
    } = await adminSupabase.rpc(
      "crownlink_battle_results_revision",
      { p_match_id: matchId }
    );

    if (revisionError) throw revisionError;

    if (!finalRevision ||
        initialRevision !== finalRevision) {
      return NextResponse.json({
        success: false,
        error: "Battle results changed while loading. Refresh and try again."
      }, { status: 409 });
    }

    const hasImportedScores =
      match.creator_one_score != null ||
      match.creator_two_score != null;

    const hasManualScores =
      results?.creator_one_score != null ||
      results?.creator_two_score != null;

    const scoreConflict =
      hasImportedScores &&
      hasManualScores &&
      (
        match.creator_one_score !== results?.creator_one_score ||
        match.creator_two_score !== results?.creator_two_score
      );

    const displayResults = hasManualScores
      ? results
      : hasImportedScores
        ? {
            ...results,
            creator_one_score: match.creator_one_score,
            creator_two_score: match.creator_two_score,
            admin_notes: results?.admin_notes ?? null,
            score_screenshot_url: results?.score_screenshot_url ?? null,
            updated_at: results?.updated_at ?? null
          }
        : results;

    return NextResponse.json({
      success: true,

      match,

      revision: finalRevision,

      score_conflict: scoreConflict,

      score_source: hasImportedScores && hasManualScores
        ? "both"
        : hasImportedScores
          ? "imported"
          : hasManualScores
            ? "manual"
            : "none",

      imported_scores: {
        creator_one_score: match.creator_one_score,
        creator_two_score: match.creator_two_score
      },

      writes_enabled: false,

      attendance:
        attendance ?? [],

      results:
        displayResults,

      enforcement:
        enforcementRows ?? [],
    }, {
      headers: {
        "Cache-Control": "private, no-store"
      }
    });
  } catch (error) {
    console.error(
      "BLOODLINE ARENA MATCH RESULTS GET ERROR:",
      error
    );

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unexpected server error.",
      },
      {
        status: 500,
      }
    );
  }
}