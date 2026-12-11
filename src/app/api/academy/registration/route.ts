
import { NextResponse } from "next/server";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getAuthenticatedUser(request: Request) {
  const authorization = request.headers.get("authorization");

  if (authorization) {
    if (!authorization.startsWith("Bearer ")) {
      return null;
    }

    const token = authorization.slice(7).trim();

    if (!token) return null;

    const admin = createAdminClient();

    const { data, error } = await admin.auth.getUser(token);

    return error ? null : data.user;
  }

  const supabase = await createClient();

  const { data, error } = await supabase.auth.getUser();

  return error ? null : data.user;
}

async function verifyAcademyUser(
  userId: string,
  readOnly = false
) {
  const admin = createAdminClient();

  const { data: role, error: roleError } = await admin
    .from("user_roles")
    .select("role, status, agency_id")
    .eq("user_id", userId)
    .maybeSingle();

  if (roleError) throw roleError;

  if (
    !role ||
    role.status !== "active" ||
    !["admin", "agent", "creator"].includes(role.role)
  ) {
    return false;
  }

  if (readOnly && role.role === "admin") {
    return true;
  }

  if (!role.agency_id) {
    return false;
  }

  const { data: agency, error: agencyError } = await admin
    .from("crownlink_agencies")
    .select("id, status")
    .eq("id", role.agency_id)
    .maybeSingle();

  if (agencyError) throw agencyError;

  return agency?.status === "active";
}

// GET: Current user's registrations and class counts.
export async function GET(request: Request) {
  try {
    const user = await getAuthenticatedUser(request);

    if (!user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    if (!(await verifyAcademyUser(user.id, true))) {
      return NextResponse.json(
        { error: "Academy access is not available." },
        { status: 403 }
      );
    }

    const admin = createAdminClient();

    const { data: classes, error: classesError } = await admin
      .from("academy_classes")
      .select("id")
      .eq("status", "published")
      .eq("visibility", "network")
      .gt("ends_at", new Date().toISOString())
      .limit(100);

    if (classesError) throw classesError;

    const ids = (classes ?? []).map((item) => item.id);

    if (ids.length === 0) {
      return NextResponse.json({
        success: true,
        registrations: [],
        counts: {},
      });
    }

    const enrollments: {
      class_id: string;
      user_id: string;
      status: string;
    }[] = [];

    const pageSize = 500;
    let offset = 0;

    while (true) {
      const { data: page, error: enrollmentError } =
        await admin
          .from("academy_enrollments")
          .select("class_id, user_id, status")
          .in("class_id", ids)
          .in("status", ["registered", "completed"])
          .order("class_id")
          .order("user_id")
          .range(offset, offset + pageSize - 1);

      if (enrollmentError) throw enrollmentError;

      enrollments.push(...(page ?? []));

      if (!page || page.length < pageSize) break;

      offset += pageSize;
    }

    const counts: Record<string, number> = {};
    const registrations: string[] = [];

    for (const enrollment of enrollments ?? []) {
      if (enrollment.status === "registered") {
        counts[enrollment.class_id] =
          (counts[enrollment.class_id] ?? 0) + 1;
      }

      if (
        enrollment.user_id === user.id &&
        ["registered", "completed"].includes(enrollment.status)
      ) {
        registrations.push(enrollment.class_id);
      }
    }

    return NextResponse.json(
      {
        success: true,
        registrations,
        counts,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("ACADEMY REGISTRATION GET ERROR:", error);

    return NextResponse.json(
      { error: "Unable to load registration data." },
      { status: 500 }
    );
  }
}

// POST: Register for a class or cancel a registration.
export async function POST(request: Request) {
  try {
    const user = await getAuthenticatedUser(request);

    if (!user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    if (!(await verifyAcademyUser(user.id))) {
      return NextResponse.json(
        { error: "Academy access is not available." },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);

    const classId = body?.classId;
    const action = body?.action;

    if (
      typeof classId !== "string" ||
      !UUID_REGEX.test(classId) ||
      !["register", "cancel"].includes(action)
    ) {
      return NextResponse.json(
        { error: "Invalid registration request." },
        { status: 400 }
      );
    }

    const admin = createAdminClient();

    if (
      process.env.VERCEL_ENV === "preview" &&
      (
        process.env.ACADEMY_REGISTRATION_TEST_ENABLED !== "true" ||
        user.id !== process.env.ACADEMY_TEST_USER_ID ||
        classId !== process.env.ACADEMY_TEST_CLASS_ID
      )
    ) {
      return NextResponse.json(
        { error: "Registration is restricted to designated preview testing." },
        { status: 403 }
      );
    }

    // Verify the class belongs to an active hosting agency.
    const { data: academyClass, error: classError } =
      await admin
        .from("academy_classes")
        .select("id, agency_id, status, visibility")
        .eq("id", classId)
        .maybeSingle();

    if (classError) throw classError;

    if (
      !academyClass ||
      academyClass.status !== "published" ||
      academyClass.visibility !== "network" ||
      !academyClass.agency_id
    ) {
      return NextResponse.json(
        { error: "This class is not available." },
        { status: 403 }
      );
    }

    const { data: hostAgency, error: hostError } =
      await admin
        .from("crownlink_agencies")
        .select("status")
        .eq("id", academyClass.agency_id)
        .maybeSingle();

    if (hostError) throw hostError;

    if (hostAgency?.status !== "active") {
      return NextResponse.json(
        { error: "The class is not available." },
        { status: 403 }
      );
    }

    // The database handles capacity atomically.
    // Never accept userId from the browser.
    const { data, error } = await admin.rpc(
      "academy_manage_registration",
      {
        p_class_id: classId,
        p_user_id: user.id,
        p_action: action,
      }
    );

    if (error) {
      const message = error.message ?? "";

      if (message.includes("This class is full")) {
        return NextResponse.json(
          { error: "This class is full." },
          { status: 409 }
        );
      }

      if (
        message.includes("Registration has closed") ||
        message.includes("Registration is unavailable") ||
        message.includes("No active registration found")
      ) {
        return NextResponse.json(
          { error: message },
          { status: 409 }
        );
      }

      console.error("ACADEMY REGISTRATION RPC ERROR:", error);

      return NextResponse.json(
        { error: "Unable to process registration." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        result: data,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("ACADEMY REGISTRATION POST ERROR:", error);

    return NextResponse.json(
      { error: "Unable to process registration." },
      { status: 500 }
    );
  }
}
