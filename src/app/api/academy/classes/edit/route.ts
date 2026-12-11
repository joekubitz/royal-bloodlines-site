import { NextResponse } from "next/server";
import { createAdminClient } from "@/app/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(request: Request) {
  // Keep this endpoint disabled until isolated testing.
  if (!["preview", "production"].includes(process.env.VERCEL_ENV ?? "") ||
    process.env.ACADEMY_CLASS_EDIT_ENABLED !== "true") {
    return NextResponse.json(
      { error: "Class editing is currently disabled." },
      { status: 403 }
    );
  }

  try {
    const admin = createAdminClient();

    const authorization =
      request.headers.get("authorization");

    const match =
      authorization?.match(/^Bearer ([^\s]+)$/i);

    if (!match) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const { data, error: authError } =
      await admin.auth.getUser(match[1]);

    if (authError || !data.user) {
      return NextResponse.json(
        { error: "Invalid session." },
        { status: 401 }
      );
    }

    const { data: role, error: roleError } = await admin
      .from("user_roles")
      .select("role,status")
      .eq("user_id", data.user.id)
      .maybeSingle();

    if (roleError) throw roleError;

    if (
      role?.role !== "admin" ||
      role.status !== "active" ||
      (process.env.VERCEL_ENV === "preview" && data.user.id !== process.env.ACADEMY_TEST_USER_ID)
    ) {
      return NextResponse.json(
        { error: "Administrator access required." },
        { status: 403 }
      );
    }

    const body = await request.json();

    if (
      !body ||
      typeof body.classId !== "string" ||
      !UUID.test(body.classId) ||
      typeof body.instructor_id !== "string" ||
      !UUID.test(body.instructor_id) ||
      typeof body.title !== "string" ||
      typeof body.description !== "string" ||
      typeof body.class_mode !== "string" ||
      typeof body.starts_at !== "string" ||
      typeof body.ends_at !== "string" ||
      !Number.isInteger(body.max_students) ||
      !Number.isInteger(body.completion_percentage) ||
      typeof body.awards_certificate !== "boolean" ||
      typeof body.awards_badge !== "boolean" ||
      typeof body.certificate_title !== "string" ||
      typeof body.badge_title !== "string" ||
      typeof body.badge_icon !== "string"
    ) {
      return NextResponse.json(
        { error: "Invalid class settings." },
        { status: 400 }
      );
    }

    // Require an explicitly configured isolated test class.
    if (
      (process.env.VERCEL_ENV === "preview" && !process.env.ACADEMY_TEST_CLASS_ID) ||
      (process.env.VERCEL_ENV === "preview" && body.classId !== process.env.ACADEMY_TEST_CLASS_ID)
    ) {
      return NextResponse.json(
        { error: "Only the designated test class can be edited." },
        { status: 403 }
      );
    }

    const { data: result, error } = await admin.rpc(
      "academy_update_class",
      {
        p_admin_id: data.user.id,
        p_class_id: body.classId,
        p_title: body.title,
        p_description: body.description,
        p_instructor_id: body.instructor_id,
        p_class_mode: body.class_mode,
        p_starts_at: body.starts_at,
        p_ends_at: body.ends_at,
        p_max_students: body.max_students,
        p_completion_percentage:
          body.completion_percentage,
        p_awards_certificate: body.awards_certificate,
        p_certificate_title: body.certificate_title,
        p_awards_badge: body.awards_badge,
        p_badge_title: body.badge_title,
        p_badge_icon: body.badge_icon,
      }
    );

    if (error) {
      console.error("ACADEMY CLASS EDIT RPC:", error);

      return NextResponse.json(
        { error: "Class update rejected. Verify eligibility and class settings." },
        { status: 409 }
      );
    }

    return NextResponse.json(result, {
      headers: {
        "Cache-Control": "private, no-store",
      },
    });

  } catch (error) {
    console.error("ACADEMY CLASS EDIT ERROR:", error);

    return NextResponse.json(
      { error: "Unable to update class." },
      { status: 500 }
    );
  }
}
