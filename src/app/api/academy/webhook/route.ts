
import { NextResponse } from "next/server";
import { WebhookReceiver } from "livekit-server-sdk";
import { createAdminClient } from "@/app/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;

  if (!apiKey || !apiSecret) {
    console.error("LiveKit webhook credentials missing.");

    return NextResponse.json(
      { error: "Webhook is not configured." },
      { status: 503 }
    );
  }

  // Verify the exact raw request body against
  // LiveKit's signed authorization header.
  let event;

  try {
    const body = await request.text();
    const authHeader = request.headers.get("Authorization");

    if (!authHeader) {
      return NextResponse.json(
        { error: "Missing webhook signature." },
        { status: 401 }
      );
    }

    const receiver = new WebhookReceiver(apiKey, apiSecret);

    event = await receiver.receive(body, authHeader);
  } catch (error) {
    console.error("Invalid LiveKit webhook:", error);

    return NextResponse.json(
      { error: "Invalid webhook signature." },
      { status: 401 }
    );
  }

  // Only attendance events need processing.
  if (
    event.event !== "participant_joined" &&
    event.event !== "participant_left"
  ) {
    return NextResponse.json({ success: true });
  }

  const roomName = event.room?.name ?? "";
  const userId = event.participant?.identity ?? "";
  const participantSid = event.participant?.sid ?? "";

  // All Academy rooms follow:
  // academy-<class UUID>
  const classId = roomName.startsWith("academy-")
    ? roomName.slice("academy-".length)
    : "";

  if (!UUID_REGEX.test(classId)) {
    // Ignore events from other LiveKit rooms.
    return NextResponse.json({
      success: true,
      ignored: true,
    });
  }

  if (!UUID_REGEX.test(userId) || !participantSid) {
    return NextResponse.json(
      { error: "Invalid participant identity." },
      { status: 400 }
    );
  }

  try {
    const admin = createAdminClient();

    // Verify the class exists before recording attendance.
    const { data: academyClass, error: classError } =
      await admin
        .from("academy_classes")
        .select("id")
        .eq("id", classId)
        .maybeSingle();

    if (classError) throw classError;

    if (!academyClass) {
      return NextResponse.json(
        { error: "Academy class not found." },
        { status: 404 }
      );
    }

    // LiveKit event creation time is in Unix seconds.
    const timestamp =
      typeof event.createdAt === "number"
        ? event.createdAt
        : Number(event.createdAt);

    if (!Number.isFinite(timestamp) || timestamp <= 0) {
      throw new Error("Invalid webhook timestamp.");
    }

    const eventTime = new Date(
      timestamp * 1000
    ).toISOString();

    const { error: attendanceError } = await admin.rpc(
      "academy_record_attendance",
      {
        p_class_id: classId,
        p_user_id: userId,
        p_participant_sid: participantSid,
        p_event_type: event.event,
        p_event_time: eventTime,
      }
    );

    if (attendanceError) throw attendanceError;

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("ACADEMY ATTENDANCE WEBHOOK ERROR:", error);

    // Non-2xx responses allow LiveKit to retry.
    return NextResponse.json(
      { error: "Unable to record attendance." },
      { status: 500 }
    );
  }
}
