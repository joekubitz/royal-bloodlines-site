
import { NextResponse } from "next/server";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function getAuthenticatedUser(request: Request) {
  const authorization = request.headers.get("authorization");

  if (authorization !== null) {
    const token = authorization.match(/^Bearer\s+(\S+)$/i)?.[1];

    if (!token) return null;

    const admin = createAdminClient();
    const { data, error } = await admin.auth.getUser(token);

    return error ? null : data.user;
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();

  return error ? null : data.user;
}

export async function GET(request: Request) {
  try {
    const user = await getAuthenticatedUser(request);

    if (!user) {
      return NextResponse.json(
        { error: "Please sign in." },
        { status: 401 }
      );
    }

    const admin = createAdminClient();

    // Verify the account is active.
    const { data: role, error: roleError } =
      await admin
        .from("user_roles")
        .select("role, status, agency_id")
        .eq("user_id", user.id)
        .maybeSingle();

    if (roleError) throw roleError;

    if (
      !role ||
      role.status !== "active" ||
      !["admin", "agent", "creator"].includes(role.role)
    ) {
      return NextResponse.json(
        { error: "Account is not authorized." },
        { status: 403 }
      );
    }

    const isAdmin = role.role === "admin";

    // Non-admin members need an active agency.
    if (!isAdmin) {
      if (!role.agency_id) {
        return NextResponse.json(
          { error: "No agency assigned to this account." },
          { status: 403 }
        );
      }

      const { data: agency, error: agencyError } =
        await admin
          .from("crownlink_agencies")
          .select("id, status")
          .eq("id", role.agency_id)
          .maybeSingle();

      if (agencyError) throw agencyError;

      if (agency?.status !== "active") {
        return NextResponse.json(
          { error: "Your agency is not active." },
          { status: 403 }
        );
      }
    }

    // Fetch published, upcoming classes only.
    const { data: classes, error: classesError } =
      await admin
        .from("academy_classes")
        .select(`
          id,
          title,
          description,
          agency_id,
          class_mode,
          visibility,
          starts_at,
          ends_at,
          max_students,
          status
        `)
        .eq("status", "published")
        .gt("ends_at", new Date().toISOString())
        .in("visibility", ["agency", "network"])
        .order("starts_at", { ascending: true })
        .limit(100);

    if (classesError) throw classesError;

    // Apply agency visibility before returning data.
    const visibleClasses = (classes ?? []).filter(
      (academyClass) => {
        if (isAdmin) return true;

        if (academyClass.visibility === "network") {
          return true;
        }

        return (
          academyClass.visibility === "agency" &&
          academyClass.agency_id === role.agency_id
        );
      }
    );

    // Include the private development classroom only
    // for the explicitly authorized test administrator.
    const testClassId = process.env.ACADEMY_TEST_CLASS_ID;

    if (
      process.env.VERCEL_ENV === "preview" &&
      process.env.ACADEMY_LIVE_TEST_ENABLED === "true" &&
      isAdmin &&
      user.id === process.env.ACADEMY_TEST_USER_ID &&
      testClassId
    ) {
      const { data: testClass, error: testError } =
        await admin
          .from("academy_classes")
          .select(`
            id,
            title,
            description,
            agency_id,
            class_mode,
            visibility,
            starts_at,
            ends_at,
            max_students,
            status
          `)
          .eq("id", testClassId)
          .eq("instructor_id", user.id)
          .eq("visibility", "invite")
          .eq("status", "published")
          .gt("ends_at", new Date().toISOString())
          .maybeSingle();

      if (testError) throw testError;

      if (testClass) {
        visibleClasses.unshift(testClass);
      }
    }

    // Load official agency names.
    const { data: agencies, error: agenciesError } =
      await admin
        .from("crownlink_agencies")
        .select("id, name, status")
        .eq("status", "active");

    if (agenciesError) throw agenciesError;

    const agencyNames = new Map(
      (agencies ?? []).map((agency) => [
        agency.id,
        agency.name,
      ])
    );

    const catalog = visibleClasses
      // Do not display classes owned by inactive agencies.
      .filter((item) =>
        item.agency_id
          ? agencyNames.has(item.agency_id)
          : false
      )
      .map((item) => ({
        ...item,
        agency_name:
          agencyNames.get(item.agency_id!) ?? "Unknown Agency",
      }));

    return NextResponse.json(
      {
        success: true,
        classes: catalog,
        isAdmin,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("ACADEMY CATALOG ERROR:", error);

    return NextResponse.json(
      { error: "Unable to load Academy classes." },
      { status: 500 }
    );
  }
}
