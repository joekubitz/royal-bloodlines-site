
import { NextResponse } from "next/server";
import { getAcademyAuthenticatedUser } from "@/app/supabase/academy-auth";
import { createAdminClient } from "@/app/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type CreateClassBody = {
  title?: string;
  description?: string;
  agency_id?: string;
  class_mode?: string;
  visibility?: string;
  starts_at?: string;
  ends_at?: string;
  max_students?: number;
  completion_percentage?: number;
  awards_certificate?: boolean;
  certificate_title?: string;
  awards_badge?: boolean;
  badge_title?: string;
  badge_icon?: string;
};

export async function POST(request: Request) {
  try {
    // 1. Authenticate using the existing website session.

    const {
      data: { user },
      error: authError,
    } = await getAcademyAuthenticatedUser(request);

    if (authError || !user) {
      return NextResponse.json(
        { error: "Please sign in." },
        { status: 401 }
      );
    }

    const admin = createAdminClient();

    // 2. Only active administrators may create classes.
    const { data: role, error: roleError } =
      await admin
        .from("user_roles")
        .select("role, status")
        .eq("user_id", user.id)
        .maybeSingle();

    if (roleError) throw roleError;

    if (
      !role ||
      role.status !== "active" ||
      role.role !== "admin"
    ) {
      return NextResponse.json(
        { error: "Administrator access required." },
        { status: 403 }
      );
    }

    // 3. Read and validate the submitted information.
    const body: CreateClassBody =
      await request.json().catch(() => ({}));

    const title =
      typeof body.title === "string"
        ? body.title.trim()
        : "";

    const description =
      typeof body.description === "string"
        ? body.description.trim()
        : "";

    if (!title || title.length > 120) {
      return NextResponse.json(
        { error: "Title must be 1–120 characters." },
        { status: 400 }
      );
    }

    if (description.length > 5000) {
      return NextResponse.json(
        { error: "Description is too long." },
        { status: 400 }
      );
    }

const classMode = body.class_mode;
const visibility = "network";

    if (
      classMode !== "interactive" &&
      classMode !== "webinar"
    ) {
      return NextResponse.json(
        { error: "Invalid class format." },
        { status: 400 }
      );
    }

   

    if (
      typeof body.agency_id !== "string" ||
      !UUID_REGEX.test(body.agency_id)
    ) {
      return NextResponse.json(
        { error: "Select a valid agency." },
        { status: 400 }
      );
    }

    const agencyId = body.agency_id;

    // 4. Verify that the selected agency is recognized.
   
    // 4. Confirm the agency exists and is active.
    const { data: agency, error: agencyError } =
      await admin
        .from("crownlink_agencies")
        .select("id, status")
        .eq("id", agencyId)
        .maybeSingle();

    if (agencyError) throw agencyError;

    if (!agency || agency.status !== "active") {
      return NextResponse.json(
        { error: "Select an active agency." },
        { status: 400 }
      );
    }


    // 5. Validate the schedule.
    if (
      typeof body.starts_at !== "string" ||
      typeof body.ends_at !== "string" ||
      !/(Z|[+-]\d{2}:\d{2})$/i.test(body.starts_at) ||
      !/(Z|[+-]\d{2}:\d{2})$/i.test(body.ends_at)
    ) {
      return NextResponse.json(
        { error: "Provide dates with a timezone." },
        { status: 400 }
      );
    }

    const start = Date.parse(body.starts_at);
    const end = Date.parse(body.ends_at);

    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start <= Date.now() ||
      end <= start ||
      end - start > 8 * 60 * 60 * 1000
    ) {
      return NextResponse.json(
        { error: "Choose a valid future class time (8 hours maximum)." },
        { status: 400 }
      );
    }

    const capacity = body.max_students ?? 50;

    if (
      !Number.isInteger(capacity) ||
      capacity < 1 ||
      capacity > 500
    ) {
      return NextResponse.json(
        { error: "Capacity must be between 1 and 500." },
        { status: 400 }
      );
    }

    const completionPercentage =
      body.completion_percentage ?? 80;

    const awardsCertificate =
      body.awards_certificate ?? false;

    const awardsBadge =
      body.awards_badge ?? false;

    const certificateTitle =
      body.certificate_title ?? "";

    const badgeTitle =
      body.badge_title ?? "";

    const badgeIcon =
      body.badge_icon ?? "graduation-cap";

    const allowedIcons = [
      "graduation-cap",
      "trophy",
      "star",
      "shield",
      "crown",
      "medal",
    ];

    if (
      !Number.isInteger(completionPercentage) ||
      completionPercentage < 1 ||
      completionPercentage > 100 ||
      typeof awardsCertificate !== "boolean" ||
      typeof awardsBadge !== "boolean" ||
      typeof certificateTitle !== "string" ||
      certificateTitle.length > 120 ||
      typeof badgeTitle !== "string" ||
      badgeTitle.length > 120 ||
      typeof badgeIcon !== "string" ||
      !allowedIcons.includes(badgeIcon)
    ) {
      return NextResponse.json(
        { error: "Invalid completion or award settings." },
        { status: 400 }
      );
    }

    // 6. Save the class as a draft.
    const { data: createdClass, error: insertError } =
      await admin
        .from("academy_classes")
        .insert({
          title,
          description,
          instructor_id: user.id,
          agency_id: agencyId,
          visibility,
          class_mode: classMode,
          starts_at: new Date(start).toISOString(),
          ends_at: new Date(end).toISOString(),
          max_students: capacity,
          completion_percentage: completionPercentage,
          awards_certificate: awardsCertificate,
          certificate_title:
            certificateTitle.trim() || null,
          awards_badge: awardsBadge,
          badge_title: badgeTitle.trim() || null,
          badge_icon: badgeIcon,
          status: "draft",
        })
        .select("id, title, status")
        .single();

    if (insertError) throw insertError;

    return NextResponse.json(
      {
        success: true,
        message: "Class draft created successfully.",
        academyClass: createdClass,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("ACADEMY CREATE CLASS ERROR:", error);

    return NextResponse.json(
      { error: "Unable to create class." },
      { status: 500 }
    );
  }
}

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
      .select("role, status")
      .eq("user_id", user.id)
      .maybeSingle();

    if (roleError) throw roleError;

    if (
      role?.role !== "admin" ||
      role?.status !== "active"
    ) {
      return NextResponse.json(
        { error: "Administrator access required." },
        { status: 403 }
      );
    }

  
    // Load official agency names from Crown Link.
    const { data: agencies, error: agenciesError } =
      await admin
        .from("crownlink_agencies")
        .select("id, name, status")
        .order("name", { ascending: true });

    if (agenciesError) throw agenciesError;

    const activeAgencies = (agencies ?? [])
      .filter((agency) => agency.status === "active")
      .map((agency) => ({
        id: agency.id,
        name: agency.name,
      }));


    const { data: classes, error: classesError } =
      await admin
        .from("academy_classes")
        .select(
          "id, title, class_mode, visibility, status, agency_id, starts_at, ends_at, max_students"
        )
        .neq("visibility", "invite")
        .order("starts_at", { ascending: true })
        .limit(100);

    if (classesError) throw classesError;

   
return NextResponse.json(
  {
    success: true,
    agencies: activeAgencies,
    classes: classes ?? [],
  },
  {
    headers: {
      "Cache-Control": "no-store",
    },
  }
);

  } catch (error) {
    console.error("ACADEMY LIST ERROR:", error);

    return NextResponse.json(
      { error: "Unable to load Academy data." },
      { status: 500 }
    );
  }
}
