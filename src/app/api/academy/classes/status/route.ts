
import { NextResponse } from "next/server";
import { getAcademyAuthenticatedUser } from "@/app/supabase/academy-auth";
import { createAdminClient } from "@/app/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(request: Request) {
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

    // Verify administrator permissions.
    const { data: role, error: roleError } = await admin
      .from("user_roles")
      .select("role, status")
      .eq("user_id", user.id)
      .maybeSingle();

    if (roleError) throw roleError;

    if (role?.role !== "admin" || role.status !== "active") {
      return NextResponse.json(
        { error: "Administrator access required." },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);

    const classId = body?.classId;
    const action = body?.action;

    if (
      typeof classId !== "string" ||
      !UUID_REGEX.test(classId) ||
      !["publish", "cancel"].includes(action)
    ) {
      return NextResponse.json(
        { error: "Invalid class or action." },
        { status: 400 }
      );
    }

    const { data: academyClass, error: classError } =
      await admin
        .from("academy_classes")
        .select(
          "id, status, starts_at, ends_at, agency_id, instructor_id"
        )
        .eq("id", classId)
        .maybeSingle();

    if (classError) throw classError;

    if (!academyClass) {
      return NextResponse.json(
        { error: "Class not found." },
        { status: 404 }
      );
    }

    let newStatus: "published" | "cancelled";

    if (action === "publish") {
      if (academyClass.status !== "draft") {
        return NextResponse.json(
          { error: "Only draft classes can be published." },
          { status: 409 }
        );
      }

      if (
        !academyClass.agency_id ||
        !academyClass.instructor_id ||
        Date.parse(academyClass.starts_at) <= Date.now() ||
        Date.parse(academyClass.ends_at) <=
          Date.parse(academyClass.starts_at)
      ) {
        return NextResponse.json(
          { error: "Check the class instructor and schedule." },
          { status: 400 }
        );
      }

      const { data: agency, error: agencyError } =
        await admin
          .from("crownlink_agencies")
          .select("id, status")
          .eq("id", academyClass.agency_id)
          .maybeSingle();

      if (agencyError) throw agencyError;

      if (!agency || agency.status !== "active") {
        return NextResponse.json(
          { error: "The selected agency is not active." },
          { status: 400 }
        );
      }

      // The assigned instructor must still be an active admin
      // or an approved instructor from the correct agency.
      const { data: instructorRole, error: instructorRoleError } =
        await admin
          .from("user_roles")
          .select("role, status, agency_id")
          .eq("user_id", academyClass.instructor_id)
          .maybeSingle();

      if (instructorRoleError) throw instructorRoleError;

      if (instructorRole?.status !== "active") {
        return NextResponse.json(
          { error: "The assigned instructor is not active." },
          { status: 400 }
        );
      }

      if (instructorRole.role !== "admin") {
        const { data: approvedInstructor, error: instructorError } =
          await admin
            .from("academy_instructors")
            .select("id")
          .eq("status", "approved")
          .is("revoked_at", null)
            .eq("user_id", academyClass.instructor_id)
            .eq("agency_id", academyClass.agency_id)
            .maybeSingle();

        if (instructorError) throw instructorError;

        if (
          instructorRole.agency_id !== academyClass.agency_id ||
          !approvedInstructor
        ) {
          return NextResponse.json(
            { error: "The instructor is not approved." },
            { status: 400 }
          );
        }
      }

      newStatus = "published";
    } else {
      if (academyClass.status !== "published") {
        return NextResponse.json(
          { error: "Only published classes can be cancelled." },
          { status: 409 }
        );
      }

      newStatus = "cancelled";
    }

    // Conditional update prevents overwriting a concurrent status change.
    const { data: updated, error: updateError } =
      await admin
        .from("academy_classes")
        .update({ status: newStatus })
        .eq("id", classId)
        .eq("status", academyClass.status)
        .select("id, title, status")
        .maybeSingle();

    if (updateError) throw updateError;

    if (!updated) {
      return NextResponse.json(
        { error: "Class status changed. Refresh and try again." },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      academyClass: updated,
    });
  } catch (error) {
    console.error("ACADEMY STATUS ERROR:", error);

    return NextResponse.json(
      { error: "Unable to update class status." },
      { status: 500 }
    );
  }
}
