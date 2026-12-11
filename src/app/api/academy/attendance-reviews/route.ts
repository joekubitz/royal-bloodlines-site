import { NextResponse } from "next/server";
import { getAcademyAuthenticatedUser } from "@/app/supabase/academy-auth";
import { createAdminClient } from "@/app/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const {
      data: { user },
      error: authError,
    } = await getAcademyAuthenticatedUser(request);

    if (authError || !user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const admin = createAdminClient();

    const { data: role, error: roleError } = await admin
      .from("user_roles")
      .select("role,status")
      .eq("user_id", user.id)
      .maybeSingle();

    if (roleError) throw roleError;

    if (
      role?.role !== "admin" ||
      role.status !== "active"
    ) {
      return NextResponse.json(
        { error: "Administrator access required." },
        { status: 403 }
      );
    }

    const previewTesting =
      process.env.VERCEL_ENV === "preview" &&
      process.env.ACADEMY_ATTENDANCE_WRITES_ENABLED === "true" &&
      Boolean(process.env.ACADEMY_TEST_CLASS_ID) &&
      user.id === process.env.ACADEMY_TEST_USER_ID;

    const { data: classes, error: classError } =
      await admin
        .from("academy_classes")
        .select(
          "id,title,starts_at,ends_at,actual_ended_at,room_closed_at,finalized_at,instructor_id"
        )
        .eq("status", "completed")
        .is("finalized_at", null)
        .order("ends_at", { ascending: false })
        .limit(100)
        .then(result => ({
          ...result,
          data: previewTesting
            ? result.data?.filter(
                row => row.id === process.env.ACADEMY_TEST_CLASS_ID
              ) ?? []
            : result.data,
        }));

    if (classError) throw classError;

    const { data: reviews, error: reviewError } =
      await admin
        .from("academy_attendance_reviews")
        .select(
          "id,class_id,user_id,event_type,event_time,reason,status,created_at"
        )
        .eq("status", "pending")
        .order("created_at", { ascending: false })
        .limit(200)
        .then(result => ({
          ...result,
          data: previewTesting
            ? result.data?.filter(
                row => row.class_id === process.env.ACADEMY_TEST_CLASS_ID
              ) ?? []
            : result.data,
        }));

    if (reviewError) throw reviewError;

    const missingDepartures = [];

    for (const item of classes ?? []) {
      const { data: attendance, error } =
        await admin
          .from("academy_attendance")
          .select("id,user_id,display_name,joined_at")
          .eq("class_id", item.id)
          .neq("user_id", item.instructor_id)
          .is("left_at", null)
          .order("joined_at")
          .order("id")
          .limit(500);

      if (error) throw error;

      for (const row of attendance ?? []) {
        const closureTime = item.room_closed_at
          ? Date.parse(item.room_closed_at)
          : NaN;

        const canResolve =
          Number.isFinite(closureTime) &&
          Date.now() >= closureTime + 360000 &&
          Date.parse(row.joined_at) <= closureTime &&
          Boolean(item.actual_ended_at);

        missingDepartures.push({
          id: row.id,
          classId: item.id,
          classTitle: item.title,
          userId: row.user_id,
          displayName:
            row.display_name ||
            `Account ${row.user_id.slice(0, 8)}`,
          joinedAt: row.joined_at,
          scheduledEnd: item.ends_at,
          actualEndedAt: item.actual_ended_at,
          roomClosedAt: item.room_closed_at,
          canResolve,
        });
      }
    }

    return NextResponse.json(
      {
        success: true,
        missingDepartures,
        reviews: reviews ?? [],
        pendingClasses: classes ?? [],
        totals: {
          missingDepartures: missingDepartures.length,
          pendingReviews: reviews?.length ?? 0,
          pendingClasses: classes?.length ?? 0,
        },
        writesEnabled: previewTesting || (process.env.VERCEL_ENV === "production" && process.env.ACADEMY_ATTENDANCE_WRITES_ENABLED === "true"),
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      }
    );

  } catch (error) {
    console.error("ACADEMY ATTENDANCE REVIEWS:", error);

    return NextResponse.json(
      { error: "Unable to load attendance reviews." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  if (
    !["preview", "production"].includes(process.env.VERCEL_ENV ?? "") ||
    process.env.ACADEMY_ATTENDANCE_WRITES_ENABLED !== "true" ||
    (process.env.VERCEL_ENV === "preview" && !process.env.ACADEMY_TEST_CLASS_ID)
  ) {
    return NextResponse.json(
      { error: "Attendance corrections are locked." },
      { status: 403 }
    );
  }

  try {
    const {
      data: { user },
      error: authError,
    } = await getAcademyAuthenticatedUser(request);

    if (authError || !user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const admin = createAdminClient();

    const { data: role, error: roleError } = await admin
      .from("user_roles")
      .select("role,status")
      .eq("user_id", user.id)
      .maybeSingle();

    if (roleError) throw roleError;

    if (
      role?.role !== "admin" ||
      role.status !== "active" ||
      (process.env.VERCEL_ENV === "preview" && user.id !== process.env.ACADEMY_TEST_USER_ID)
    ) {
      return NextResponse.json(
        { error: "Administrator access required." },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);

    const uuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (body?.action === "dismiss_exception") {
      if (
        typeof body.reviewId !== "string" ||
        !uuid.test(body.reviewId) ||
        typeof body.notes !== "string" ||
        body.notes.trim().length < 10 ||
        body.notes.trim().length > 2000
      ) {
        return NextResponse.json(
          { error: "Invalid exception review." },
          { status: 400 }
        );
      }

      const { data: review, error: reviewError } =
        await admin
          .from("academy_attendance_reviews")
          .select("id,class_id,status")
          .eq("id", body.reviewId)
          .maybeSingle();

      if (reviewError) throw reviewError;

      if (!review) {
        return NextResponse.json(
          { error: "Attendance exception not found." },
          { status: 404 }
        );
      }

      if (
        (process.env.VERCEL_ENV === "preview" && review.class_id !== process.env.ACADEMY_TEST_CLASS_ID)
      ) {
        return NextResponse.json(
          { error: "Only designated test class exceptions may be reviewed." },
          { status: 403 }
        );
      }

      if (review.status !== "pending") {
        return NextResponse.json(
          { error: "This exception has already been reviewed." },
          { status: 409 }
        );
      }

      const { data: result, error: resolutionError } =
        await admin.rpc(
          "academy_resolve_attendance_exception",
          {
            p_review_id: body.reviewId,
            p_admin_id: user.id,
            p_notes: body.notes.trim(),
          }
        );

      if (resolutionError || result?.success !== true) {
        return NextResponse.json(
          { error: "Exception dismissal rejected. Refresh and review the record." },
          { status: 409 }
        );
      }

      return NextResponse.json(
        {
          success: true,
          message: "Attendance exception dismissed.",
        },
        {
          headers: {
            "Cache-Control": "private, no-store",
          },
        }
      );
    }

    if (
      !body ||
      typeof body.attendanceId !== "string" ||
      !uuid.test(body.attendanceId) ||
      typeof body.leftAt !== "string" ||
      !/(Z|[+-]\d{2}:\d{2})$/.test(body.leftAt) ||
      !Number.isFinite(Date.parse(body.leftAt)) ||
      typeof body.notes !== "string" ||
      body.notes.trim().length < 10 ||
      body.notes.trim().length > 2000
    ) {
      return NextResponse.json(
        { error: "Invalid attendance correction." },
        { status: 400 }
      );
    }

    const { data: attendance, error: attendanceError } =
      await admin
        .from("academy_attendance")
        .select("id,class_id,joined_at,left_at")
        .eq("id", body.attendanceId)
        .maybeSingle();

    if (attendanceError) throw attendanceError;

    if (!attendance) {
      return NextResponse.json(
        { error: "Attendance record not found." },
        { status: 404 }
      );
    }

    if (
      (process.env.VERCEL_ENV === "preview" && attendance.class_id !== process.env.ACADEMY_TEST_CLASS_ID)
    ) {
      return NextResponse.json(
        { error: "Only designated test class records may be corrected." },
        { status: 403 }
      );
    }

    if (attendance.left_at !== null) {
      return NextResponse.json(
        { error: "Attendance record is already closed." },
        { status: 409 }
      );
    }

    const { error: correctionError } = await admin.rpc(
      "academy_resolve_missing_departure",
      {
        p_attendance_id: body.attendanceId,
        p_admin_id: user.id,
        p_left_at: new Date(body.leftAt).toISOString(),
        p_notes: body.notes.trim(),
      }
    );

    if (correctionError) {
      console.error(
        "ACADEMY ATTENDANCE CORRECTION:",
        correctionError
      );

      return NextResponse.json(
        { error: "Correction rejected. Refresh the record and verify the departure time." },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Attendance departure recorded successfully.",
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      }
    );

  } catch (error) {
    console.error("ACADEMY ATTENDANCE CORRECTION:", error);

    return NextResponse.json(
      { error: "Unable to correct attendance." },
      { status: 500 }
    );
  }
}
