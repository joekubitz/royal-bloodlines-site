import { RoomServiceClient } from "livekit-server-sdk";
import { createAdminClient } from "@/app/supabase/admin";

export async function closeExpiredAcademyClass(
  classId: string
) {
  if (
    process.env.ACADEMY_FINALIZATION_ENABLED !== "true" ||
    !["preview", "production"].includes(process.env.VERCEL_ENV ?? "") ||
    (process.env.VERCEL_ENV === "preview" && (
      !process.env.ACADEMY_TEST_CLASS_ID ||
      classId !== process.env.ACADEMY_TEST_CLASS_ID
    ))
  ) {
    throw new Error("Automatic classroom closure is locked.");
  }

  const admin = createAdminClient();

  const { data: item, error } = await admin
    .from("academy_classes")
    .select(
      "id,status,starts_at,ends_at,actual_ended_at,room_closed_at,finalized_at"
    )
    .eq("id", classId)
    .single();

  if (error) throw error;

  if (item.finalized_at) {
    return { status: "already_finalized" };
  }

  const url = process.env.LIVEKIT_URL;
  const key = process.env.LIVEKIT_API_KEY;
  const secret = process.env.LIVEKIT_API_SECRET;

  if (!url || !key || !secret) {
    throw new Error("LiveKit is not configured.");
  }

  const now = Date.now();
  const scheduledEnd = Date.parse(item.ends_at);

  if (!Number.isFinite(scheduledEnd)) {
    throw new Error("Invalid class schedule.");
  }

  if (
    ["published", "live"].includes(item.status) &&
    scheduledEnd <= now
  ) {
    const { data: updated, error: updateError } =
      await admin
        .from("academy_classes")
        .update({
          status: "completed",
          actual_ended_at: item.ends_at,
          completed_at: new Date().toISOString(),
        })
        .eq("id", classId)
        .eq("ends_at", item.ends_at)
        .in("status", ["published", "live"])
        .select("id")
        .maybeSingle();

    if (updateError) throw updateError;

    if (!updated) {
      return { status: "status_changed" };
    }

  } else if (item.status === "completed") {
    if (!item.actual_ended_at) {
      return { status: "manual_review_required" };
    }
  } else {
    return { status: "not_due" };
  }

  const livekit = new RoomServiceClient(url, key, secret);
  const roomName = `academy-${classId}`;

  const rooms = await livekit.listRooms([roomName]);

  if (rooms.length > 0) {
    const { error: resetError } = await admin
      .from("academy_classes")
      .update({ room_closed_at: null })
      .eq("id", classId)
      .eq("status", "completed")
      .is("finalized_at", null);

    if (resetError) throw resetError;

    await livekit.deleteRoom(roomName);

  } else if (item.room_closed_at) {
    return { status: "closure_reconfirmed" };
  }

  const remaining = await livekit.listRooms([roomName]);

  if (remaining.length > 0) {
    throw new Error("Room closure could not be confirmed.");
  }

  const { error: closureError } = await admin
    .from("academy_classes")
    .update({
      room_closed_at: new Date().toISOString(),
    })
    .eq("id", classId)
    .eq("status", "completed")
    .is("room_closed_at", null)
    .is("finalized_at", null);

  if (closureError) throw closureError;

  return { status: "closed" };
}
