import { NextResponse } from "next/server";
import { createAdminClient } from "@/app/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  try {
    const admin = createAdminClient();

    const match = request.headers
      .get("authorization")
      ?.match(/^Bearer ([^\s]+)$/i);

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
      role.status !== "active"
    ) {
      return NextResponse.json(
        { error: "Administrator access required." },
        { status: 403 }
      );
    }

    const classId = new URL(request.url)
      .searchParams.get("classId");

    if (!classId || !UUID.test(classId)) {
      return NextResponse.json(
        { error: "Invalid class ID." },
        { status: 400 }
      );
    }

    const { data: item, error: classError } = await admin
      .from("academy_classes")
      .select(`
        id,
        title,
        description,
        instructor_id,
        agency_id,
        class_mode,
        visibility,
        status,
        starts_at,
        ends_at,
        max_students,
        completion_percentage,
        awards_certificate,
        certificate_title,
        awards_badge,
        badge_title,
        badge_icon,
        finalized_at
      `)
      .eq("id", classId)
      .maybeSingle();

    if (classError) throw classError;

    if (!item) {
      return NextResponse.json(
        { error: "Class not found." },
        { status: 404 }
      );
    }

    const [agency, enrollment, approved, administrators] =
      await Promise.all([
        admin
          .from("crownlink_agencies")
          .select("id,name,status")
          .eq("id", item.agency_id)
          .maybeSingle(),

        admin
          .from("academy_enrollments")
          .select("id", { count: "exact", head: true })
          .eq("class_id", classId)
          .in("status", ["registered", "completed"]),

        admin
          .from("academy_instructors")
          .select("user_id")
          .eq("agency_id", item.agency_id)
          .eq("status", "approved")
          .is("revoked_at", null)
          .order("user_id")
          .limit(200),

        admin
          .from("user_roles")
          .select("user_id")
          .eq("role", "admin")
          .eq("status", "active")
          .order("user_id")
          .limit(200),
      ]);

    if (agency.error) throw agency.error;
    if (enrollment.error) throw enrollment.error;
    if (approved.error) throw approved.error;
    if (administrators.error) throw administrators.error;

    const ids = [
      ...new Set([
        ...(approved.data ?? []).map(x => x.user_id),
        ...(administrators.data ?? []).map(x => x.user_id),
      ]),
    ];

    const instructors: {
      id: string;
      name: string;
      role: string;
    }[] = [];

    // Process in small batches to avoid excessive parallel requests.
    for (let offset = 0; offset < ids.length; offset += 10) {
      await Promise.all(
        ids.slice(offset, offset + 10).map(async id => {
          const { data: candidate, error } = await admin
            .from("user_roles")
            .select("role,status,agency_id")
            .eq("user_id", id)
            .maybeSingle();

          if (error) throw error;

          if (!candidate || candidate.status !== "active") {
            return;
          }

          if (
            candidate.role !== "admin" &&
            (
              !["agent", "creator"].includes(candidate.role) ||
              candidate.agency_id !== item.agency_id
            )
          ) {
            return;
          }

          const { data: account, error: accountError } =
            await admin.auth.admin.getUserById(id);

          if (accountError) throw accountError;
          if (!account.user) return;

          const metadata = account.user.user_metadata ?? {};

          const possibleNames = [
            metadata.display_name,
            metadata.full_name,
            metadata.name,
            metadata.username,
          ];

          const name = possibleNames.find(
            value =>
              typeof value === "string" &&
              value.trim().length > 0 &&
              !value.includes("@") &&
              !/[\x00-\x1F\x7F]/.test(value)
          );

          instructors.push({
            id,
            name: typeof name === "string"
              ? name.trim().slice(0, 120)
              : `Instructor ${id.slice(0, 8)}`,
            role: candidate.role,
          });
        })
      );
    }

    instructors.sort(
      (a, b) => a.name.localeCompare(b.name)
    );

    const registeredCount = enrollment.count ?? 0;

    const canEdit =
      ["draft", "published"].includes(item.status) &&
      !item.finalized_at &&
      agency.data?.status === "active" &&
      Date.now() <
        new Date(item.starts_at).getTime() - 15 * 60 * 1000;

    return NextResponse.json(
      {
        success: true,
        academyClass: item,
        agencyName: agency.data?.name ?? "Unknown Agency",
        registeredCount,
        instructors,
        canEdit,
        commitmentsLocked:
          item.status === "published" && registeredCount > 0,
        writesEnabled:
          ["preview", "production"].includes(process.env.VERCEL_ENV ?? "") &&
          process.env.ACADEMY_CLASS_EDIT_ENABLED === "true" &&
          (process.env.VERCEL_ENV === "production" ||
            process.env.ACADEMY_TEST_CLASS_ID === classId),
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      }
    );

  } catch (error) {
    console.error("ACADEMY CLASS DETAILS:", error);

    return NextResponse.json(
      { error: "Unable to load class details." },
      { status: 500 }
    );
  }
}
