
import { NextResponse } from "next/server";
import { AccessToken } from "livekit-server-sdk";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getAuthenticatedUser(request: Request) {
  const authorization = request.headers.get("authorization");

  if (authorization) {
    if (!authorization.startsWith("Bearer ")) {
      return null;
    }

    const accessToken = authorization.slice(7).trim();
    if (!accessToken) return null;

    const admin = createAdminClient();
    const { data, error } =
      await admin.auth.getUser(accessToken);

    return error ? null : data.user;
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();

  return error ? null : data.user;
}

export async function POST(request: Request) {
  try {
    // Step 1: Authenticate website or mobile user.
    const user = await getAuthenticatedUser(request);

    if (!user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const admin = createAdminClient();

    // Step 2: Verify active account and assigned role.
    const { data: userRole, error: roleError } =
      await admin
        .from("user_roles")
        .select("role, status, agency_id")
        .eq("user_id", user.id)
        .maybeSingle();

    if (roleError) throw roleError;

    if (
      !userRole ||
      userRole.status !== "active" ||
      !["admin", "agent", "creator"].includes(userRole.role)
    ) {
      return NextResponse.json(
        { error: "Account is not authorized." },
        { status: 403 }
      );
    }

    
    const isAdmin = userRole.role === "admin";

    // Platform admins can manage network-wide classes
    // without belonging to a specific agency.
    // Creators and agents must belong to an active agency.
    if (!isAdmin) {
      if (!userRole.agency_id) {
        return NextResponse.json(
          { error: "An agency membership is required." },
          { status: 403 }
        );
      }

      const { data: activeAgency, error: agencyError } =
        await admin
          .from("crownlink_agencies")
          .select("id, status")
          .eq("id", userRole.agency_id)
          .maybeSingle();

      if (agencyError) throw agencyError;

      if (activeAgency?.status !== "active") {
        return NextResponse.json(
          { error: "Your agency is not active." },
          { status: 403 }
        );
      }
    }

    // Step 3: Validate requested class.
    const body = await request.json().catch(() => null);
    const classId = body?.classId;

    // Name chosen in the pre-join lobby.
    const requestedName = body?.displayName;

    if (
      typeof requestedName !== "string" ||
      requestedName.trim().length < 2 ||
      requestedName.trim().length > 40 ||
      /[\x00-\x1f\x7f]/.test(requestedName) ||
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(requestedName.trim())
    ) {
      return NextResponse.json(
        {
          error:
            "Enter a display name between 2 and 40 characters. Do not use an email address.",
        },
        { status: 400 }
      );
    }

    const displayName = requestedName.trim();

    if (
      typeof classId !== "string" ||
      !uuidPattern.test(classId)
    ) {
      return NextResponse.json(
        { error: "A valid class ID is required." },
        { status: 400 }
      );
    }

    const { data: academyClass, error: classError } =
      await admin
        .from("academy_classes")
        .select(`
          id,
          title,
          instructor_id,
          agency_id,
          visibility,
          class_mode,
          status,
          starts_at,
          ends_at
        `)
        .eq("id", classId)
        .maybeSingle();

    if (classError) throw classError;

    if (!academyClass) {
      return NextResponse.json(
        { error: "Class not found." },
        { status: 404 }
      );
    }

    // Step 4: Check class status and schedule.
    if (
      !["published", "live"].includes(academyClass.status)
    ) {
      return NextResponse.json(
        { error: "Classroom is not available." },
        { status: 403 }
      );
    }

    const now = Date.now();
    const start = Date.parse(academyClass.starts_at);
    const end = Date.parse(academyClass.ends_at);

    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      now < start - 15 * 60 * 1000 ||
      now > end
    ) {
      return NextResponse.json(
        { error: "Classroom is not currently open." },
        { status: 403 }
      );
    }

    // Step 5: Enforce agency separation.
    const classAgencyId = academyClass.agency_id;

    if (!classAgencyId) {
      return NextResponse.json(
        { error: "Classroom hosting agency is unavailable." },
        { status: 403 }
      );
    }

    const { data: hostAgency, error: hostError } =
      await admin
        .from("crownlink_agencies")
        .select("id,status")
        .eq("id", classAgencyId)
        .maybeSingle();

    if (hostError) throw hostError;

    if (hostAgency?.status !== "active") {
      return NextResponse.json(
        { error: "Classroom hosting agency is inactive." },
        { status: 403 }
      );
    }

    const userAgencyId = userRole.agency_id;

    const sameAgency =
      Boolean(classAgencyId) &&
      classAgencyId === userAgencyId;

    let visibilityAllowed = false;

    switch (academyClass.visibility) {
      case "agency":
        visibilityAllowed = isAdmin || sameAgency;
        break;

      case "network":
        visibilityAllowed =
          isAdmin || Boolean(userAgencyId);
        break;

      case "invite":
        // Restricted development classroom.
        visibilityAllowed =
          process.env.VERCEL_ENV === "preview" &&
          process.env.ACADEMY_LIVE_TEST_ENABLED === "true" &&
          classId === process.env.ACADEMY_TEST_CLASS_ID &&
          user.id === process.env.ACADEMY_TEST_USER_ID &&
          isAdmin &&
          academyClass.instructor_id === user.id;
        break;

      default:
        visibilityAllowed = false;
    }

    if (!visibilityAllowed) {
      return NextResponse.json(
        { error: "You cannot access this classroom." },
        { status: 403 }
      );
    }

    // All active platform administrators are instructors.
    // Non-admin instructors must be assigned and approved.
    const assignedInstructor =
      academyClass.instructor_id === user.id;

    let isInstructor = isAdmin;

    if (
      !isAdmin &&
      assignedInstructor &&
      sameAgency &&
      classAgencyId
    ) {
      const { data: instructor, error: instructorError } =
        await admin
          .from("academy_instructors")
          .select("id")
          .eq("user_id", user.id)
          .eq("agency_id", classAgencyId)
          .eq("status", "approved")
          .is("revoked_at", null)
          .maybeSingle();

      if (instructorError) throw instructorError;

      isInstructor = Boolean(instructor);
    }

    // Step 7: Verify active enrollment.
    const { data: enrollment, error: enrollmentError } =
      await admin
        .from("academy_enrollments")
        .select("id")
        .eq("class_id", classId)
        .eq("user_id", user.id)
        .eq("status", "registered")
        .maybeSingle();

    if (enrollmentError) throw enrollmentError;

    if (!isInstructor && !enrollment) {
      return NextResponse.json(
        { error: "You must register for this class." },
        { status: 403 }
      );
    }

    // Step 8: Configure classroom privileges.
    const canPublish =
      isInstructor ||
      academyClass.class_mode === "interactive";

    if (
      !["interactive", "webinar"].includes(
        academyClass.class_mode
      )
    ) {
      return NextResponse.json(
        { error: "Invalid classroom format." },
        { status: 500 }
      );
    }

    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;
    const serverUrl = process.env.LIVEKIT_URL;

    if (!apiKey || !apiSecret || !serverUrl) {
      console.error("Academy LiveKit configuration missing");

      return NextResponse.json(
        { error: "Classroom is not configured." },
        { status: 503 }
      );
    }

    // Step 9: Issue a classroom-specific token.
    const roomName = `academy-${academyClass.id}`;

   
    const { data: currentClass, error: currentClassError } =
      await admin
        .from("academy_classes")
        .select("status,starts_at,ends_at,actual_ended_at,room_closed_at")
        .eq("id", classId)
        .maybeSingle();

    if (currentClassError) throw currentClassError;

    const remainingSeconds = Math.floor(
      (Date.parse(currentClass?.ends_at ?? "") - Date.now()) / 1000
    );

    if (
      !currentClass ||
      !["published", "live"].includes(currentClass.status) ||
      currentClass.actual_ended_at ||
      currentClass.room_closed_at ||
      currentClass.starts_at !== academyClass.starts_at ||
      currentClass.ends_at !== academyClass.ends_at ||
      !Number.isFinite(remainingSeconds) ||
      remainingSeconds <= 0
    ) {
      return NextResponse.json(
        { error: "Classroom is closing or no longer available." },
        { status: 403 }
      );
    }

    const tokenLifetime = Math.min(300, remainingSeconds);

    const token = new AccessToken(apiKey, apiSecret, {
      // Keep the real authenticated user ID for security.
      identity: user.id,

      // Use the name entered in the pre-join lobby.
      name: displayName,

      ttl: tokenLifetime,
      metadata: JSON.stringify({
        academyRole: isInstructor ? "instructor" : "student",
      }),
    });



    token.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish,
      canSubscribe: true,
      canPublishData: canPublish,
    });

    return NextResponse.json(
      {
        success: true,
        token: await token.toJwt(),
        serverUrl,
        roomName,
        instructorId: academyClass.instructor_id,
        classMode: academyClass.class_mode,
        isInstructor,
        canPublish,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("ROYALS ACADEMY TOKEN ERROR:", error);

    return NextResponse.json(
      { error: "Unable to access classroom." },
      { status: 500 }
    );
  }
}
