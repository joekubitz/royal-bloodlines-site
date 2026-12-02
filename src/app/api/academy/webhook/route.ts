
import { NextResponse } from "next/server";
import { WebhookReceiver } from "livekit-server-sdk";
import { createAdminClient } from "@/app/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidDisplayName(value: unknown): value is string {
  if (typeof value !== "string") {
    return false;
  }

  const name = value.trim();

  return (
    name.length >= 2 &&
    name.length <= 40 &&
    !/[\x00-\x1f\x7f]/.test(name) &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(name)
  );
}

export async function POST(request: Request) {
  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;

  if (!apiKey || !apiSecret) {
    console.error(
      "ROYALS ACADEMY WEBHOOK: LiveKit credentials missing."
    );

    return NextResponse.json(
      { error: "Webhook is not configured." },
      { status: 503 }
    );
  }

  // STEP 1: Verify the signed LiveKit webhook.
  let event;

  try {
    const rawBody = await request.text();
    const authorization =
      request.headers.get("Authorization");

    if (!authorization) {
      return NextResponse.json(
        { error: "Missing webhook signature." },
        { status: 401 }
      );
    }

    const receiver = new WebhookReceiver(
      apiKey,
      apiSecret
    );

    event = await receiver.receive(
      rawBody,
      authorization
    );
  } catch (error) {
    console.error(
      "ROYALS ACADEMY: Invalid webhook signature.",
      error
    );

    return NextResponse.json(
      { error: "Invalid webhook signature." },
      { status: 401 }
    );
  }

  // STEP 2: Only process attendance events.
  if (
    event.event !== "participant_joined" &&
    event.event !== "participant_left"
  ) {
    return NextResponse.json({
      success: true,
      ignored: true,
    });
  }

  const roomName = event.room?.name ?? "";
  const userId = event.participant?.identity ?? "";
  const participantSid = event.participant?.sid ?? "";

  // Academy room names follow academy-<class UUID>.
  const classId = roomName.startsWith("academy-")
    ? roomName.slice("academy-".length)
    : "";

  // Ignore rooms that don't belong to Royals Academy.
  if (!UUID_REGEX.test(classId)) {
    return NextResponse.json({
      success: true,
      ignored: true,
    });
  }

  if (
    !UUID_REGEX.test(userId) ||
    typeof participantSid !== "string" ||
    participantSid.length === 0 ||
    participantSid.length > 200
  ) {
    console.error(
      "ROYALS ACADEMY WEBHOOK: Invalid participant identity."
    );

    return NextResponse.json(
      { error: "Invalid participant identity." },
      { status: 400 }
    );
  }

  try {
    const admin = createAdminClient();

    // STEP 3: Confirm the classroom exists.
    const {
      data: academyClass,
      error: classError,
    } = await admin
      .from("academy_classes")
      .select("id")
      .eq("id", classId)
      .maybeSingle();

    if (classError) {
      throw classError;
    }

    if (!academyClass) {
      return NextResponse.json(
        { error: "Academy class not found." },
        { status: 404 }
      );
    }

    // STEP 4: Convert LiveKit's Unix timestamp to ISO.
    const timestamp = Number(event.createdAt);

    if (
      !Number.isFinite(timestamp) ||
      timestamp <= 0
    ) {
      throw new Error(
        "Invalid LiveKit webhook timestamp."
      );
    }

    const eventTime = new Date(
      timestamp * 1000
    ).toISOString();

    // Record attendance and display name atomically.

    const rawName = event.participant?.name;

    const displayName = isValidDisplayName(rawName)
      ? rawName.trim()
      : null;

    const { error: attendanceError } =
      await admin.rpc(
        "academy_record_attendance_webhook",
        {
          p_class_id: classId,
          p_user_id: userId,
          p_participant_sid: participantSid,
          p_event_type: event.event,
          p_event_time: eventTime,
          p_display_name: displayName,
        }
      );

    if (attendanceError) {
      throw attendanceError;
    }

    // STEP 8: Confirm successful webhook processing.
    return NextResponse.json({
      success: true,
    });
  } catch (error) {
    console.error(
      "ROYALS ACADEMY ATTENDANCE WEBHOOK ERROR:",
      error
    );

    // Allow LiveKit to retry failed webhook processing.
    return NextResponse.json(
      {
        error: "Unable to record Academy attendance.",
      },
      { status: 500 }
    );
  }
}
