import { NextResponse } from "next/server";
import { AccessToken } from "livekit-server-sdk";
import { getAcademyAuthenticatedUser } from "@/app/supabase/academy-auth";
import { createAdminClient } from "@/app/supabase/admin";

export async function POST(request: Request) {
  if (
    process.env.VERCEL_ENV !== "preview" ||
    process.env.ACADEMY_LIVE_TEST_ENABLED !== "true"
  ) {
    return NextResponse.json(
      { error: "Media testing is disabled." },
      { status: 403 }
    );
  }

  try {
    const {
      data: { user },
      error: authError,
    } = await getAcademyAuthenticatedUser(request);

    console.info("ACADEMY MEDIA TEST AUTH", {
      authorizationPresent: request.headers.has("authorization"),
      authenticationFailed: Boolean(authError),
      userAuthenticated: Boolean(user),
      configuredUserPresent: Boolean(process.env.ACADEMY_TEST_USER_ID),
      userMatches: Boolean(user && user.id === process.env.ACADEMY_TEST_USER_ID),
    });

    if (
      authError || !user ||
      user.id !== process.env.ACADEMY_TEST_USER_ID
    ) {
      return NextResponse.json(
        { error: "Access denied." },
        { status: 403 }
      );
    }

    const admin = createAdminClient();

    const { data: role, error } = await admin
      .from("user_roles")
      .select("role,status")
      .eq("user_id", user.id)
      .maybeSingle();

    if (error || role?.role !== "admin" || role.status !== "active") {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      );
    }

    const body = await request.json();

    const classId = "ab5dd233-d84f-4553-af8b-165d71a3415c";

    if (
      body.classId !== classId ||
      process.env.ACADEMY_TEST_CLASS_ID !== classId
    ) {
      return NextResponse.json(
        { error: "Invalid test classroom." },
        { status: 403 }
      );
    }

    const key = process.env.LIVEKIT_API_KEY;
    const secret = process.env.LIVEKIT_API_SECRET;
    const serverUrl = process.env.LIVEKIT_URL;

    if (!key || !secret || !serverUrl) {
      throw new Error("LiveKit configuration unavailable.");
    }

    const roomName = `royals-media-test-${classId}`;

    const token = new AccessToken(key, secret, {
      identity: user.id,
      name: "Development Instructor",
      ttl: 300,
    });

    token.addGrant({
      room: roomName,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
      canPublishData: false,
    });

    return NextResponse.json({
      success: true,
      token: await token.toJwt(),
      serverUrl,
      roomName,
      classMode: "interactive",
      instructorId: user.id,
      isInstructor: true,
      canPublish: true,
    }, {
      headers: { "Cache-Control": "no-store" },
    });

  } catch {
    return NextResponse.json(
      { error: "Unable to initialize media test." },
      { status: 500 }
    );
  }
}
