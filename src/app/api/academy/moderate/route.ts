
import { NextResponse } from "next/server";
import {
  RoomServiceClient,
  TrackSource,
} from "livekit-server-sdk";
import { getAcademyAuthenticatedUser } from "@/app/supabase/academy-auth";
import { createAdminClient } from "@/app/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Action = "mute" | "remove" | "end";

export async function POST(request: Request) {
  try {
    // Authenticate using the existing website session.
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

    const body = await request.json().catch(() => null);
    const classId = body?.classId;
    const action: unknown = body?.action;
    const targetId: unknown = body?.targetId;

    if (
      typeof classId !== "string" ||
      !UUID_REGEX.test(classId) ||
      !["mute", "remove", "end"].includes(String(action))
    ) {
      return NextResponse.json(
        { error: "Invalid moderation request." },
        { status: 400 }
      );
    }

    const moderatorAction = action as Action;
    const admin = createAdminClient();

    // Verify active role from the database, not the browser.
    const { data: role, error: roleError } = await admin
      .from("user_roles")
      .select("role, status, agency_id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (roleError) throw roleError;

    if (role?.status !== "active") {
      return NextResponse.json(
        { error: "Account is not active." },
        { status: 403 }
      );
    }

    const { data: academyClass, error: classError } =
      await admin
        .from("academy_classes")
        .select(
          "id, instructor_id, agency_id, status, starts_at, ends_at"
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

    const isAdmin = role.role === "admin";
    let isInstructor = false;

    if (
      !isAdmin &&
      academyClass.instructor_id === user.id &&
      academyClass.agency_id &&
      role.agency_id === academyClass.agency_id
    ) {
      const { data: agency, error: agencyError } = await admin
        .from("crownlink_agencies")
        .select("status")
        .eq("id", academyClass.agency_id)
        .maybeSingle();

      if (agencyError) throw agencyError;

      const { data: instructor, error: instructorError } =
        await admin
          .from("academy_instructors")
          .select("id")
          .eq("status", "approved")
          .is("revoked_at", null)
          .eq("user_id", user.id)
          .eq("agency_id", academyClass.agency_id)
          .eq("status", "approved")
          .maybeSingle();

      if (instructorError) throw instructorError;

      isInstructor =
        agency?.status === "active" && Boolean(instructor);
    }

    if (!isAdmin && !isInstructor) {
      return NextResponse.json(
        { error: "Instructor or administrator access required." },
        { status: 403 }
      );
    }

    if (
      academyClass.status !== "published" &&
      academyClass.status !== "live"
    ) {
      return NextResponse.json(
        { error: "This class cannot be moderated." },
        { status: 409 }
      );
    }

    // For participant actions, require an open class window.
    if (moderatorAction !== "end") {
      const now = Date.now();
      const start = Date.parse(academyClass.starts_at);
      const end = Date.parse(academyClass.ends_at);

      if (
        now < start - 15 * 60 * 1000 ||
        now > end
      ) {
        return NextResponse.json(
          { error: "The classroom is outside its scheduled time." },
          { status: 409 }
        );
      }
    }

    const url = process.env.LIVEKIT_URL;
    const key = process.env.LIVEKIT_API_KEY;
    const secret = process.env.LIVEKIT_API_SECRET;

    if (!url || !key || !secret) {
      return NextResponse.json(
        { error: "LiveKit is not configured." },
        { status: 503 }
      );
    }

    const livekit = new RoomServiceClient(url, key, secret);
    const roomName = `academy-${academyClass.id}`;

    // End the class and disconnect all participants.
    if (moderatorAction === "end") {
      const endedAt = new Date().toISOString();

      if (Date.parse(endedAt) <= Date.parse(academyClass.starts_at)) {
        return NextResponse.json(
          { error: "Class has not started. Cancel it instead." },
          { status: 409 }
        );
      }

      const { data: updated, error: updateError } =
        await admin
          .from("academy_classes")
          .update({
            status: "completed",
            completed_at: endedAt,
            actual_ended_at: endedAt,
          })
          .eq("id", classId)
          .in("status", ["published", "live"])
          .select("id")
          .maybeSingle();

      if (updateError) throw updateError;

      if (!updated) {
        return NextResponse.json(
          { error: "Class status has already changed." },
          { status: 409 }
        );
      }

      const rooms = await livekit.listRooms([roomName]);

      if (rooms.length > 0) {
        await livekit.deleteRoom(roomName);
      }

      const remainingRooms = await livekit.listRooms([roomName]);

      if (remainingRooms.length > 0) {
        throw new Error("Classroom closure could not be confirmed.");
      }

      const { error: closureError } = await admin
        .from("academy_classes")
        .update({
          room_closed_at: new Date().toISOString(),
        })
        .eq("id", classId)
        .eq("status", "completed")
        .is("room_closed_at", null);

      if (closureError) throw closureError;

      return NextResponse.json({
        success: true,
        message: "Class ended. Attendance is pending finalization.",
      });
    }

    // Mute/remove actions require a valid connected participant.
    if (
      typeof targetId !== "string" ||
      !UUID_REGEX.test(targetId)
    ) {
      return NextResponse.json(
        { error: "Invalid participant." },
        { status: 400 }
      );
    }

    if (
      targetId === user.id ||
      targetId === academyClass.instructor_id
    ) {
      return NextResponse.json(
        { error: "Cannot moderate yourself or the instructor." },
        { status: 403 }
      );
    }

    // Protect other platform administrators.
    const { data: targetRole, error: targetRoleError } =
      await admin
        .from("user_roles")
        .select("role")
        .eq("user_id", targetId)
        .maybeSingle();

    if (targetRoleError) throw targetRoleError;

    if (targetRole?.role === "admin") {
      return NextResponse.json(
        { error: "Cannot moderate another administrator." },
        { status: 403 }
      );
    }

    // Confirm the target is actually inside this LiveKit room.
    const participants = await livekit.listParticipants(roomName);
    const target = participants.find(
      (participant) => participant.identity === targetId
    );

    if (!target) {
      return NextResponse.json(
        { error: "Participant is no longer connected." },
        { status: 404 }
      );
    }

    if (moderatorAction === "remove") {
      await livekit.removeParticipant(roomName, targetId);

      return NextResponse.json({
        success: true,
        message: "Participant removed from classroom.",
      });
    }

    // Find the actual microphone track server-side.
    const microphoneTrack = target.tracks.find(
      (track) => track.source === TrackSource.MICROPHONE
    );

    if (!microphoneTrack) {
      return NextResponse.json(
        { error: "Participant has no published microphone track." },
        { status: 409 }
      );
    }

    await livekit.mutePublishedTrack(
      roomName,
      targetId,
      microphoneTrack.sid,
      true
    );

    return NextResponse.json({
      success: true,
      message: "Participant microphone muted.",
    });
  } catch (error) {
    console.error("ACADEMY MODERATION ERROR:", error);

    return NextResponse.json(
      { error: "Unable to complete moderation action." },
      { status: 500 }
    );
  }
}
