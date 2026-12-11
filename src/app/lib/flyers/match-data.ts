import { createAdminClient } from "@/app/supabase/admin";

export async function loadFlyerMatch(matchId: string) {
  const db = createAdminClient();

  const { data: match, error: matchError } = await db
    .from("crownlink_matches")
    .select(`
      id,
      event_id,
      creator_one_id,
      creator_two_id,
      status,
      event_date_id,
      schedule_slot_id
    `)
    .eq("id", matchId)
    .eq("status", "approved")
    .single();

  if (matchError || !match) {
    throw new Error("Approved battle not found.");
  }

  const ids = [
    match.creator_one_id,
    match.creator_two_id
  ];

  const [profiles, photos, date, slot, event] =
    await Promise.all([
      db.from("crownlink_profiles")
        .select("user_id,display_name,tiktok_username")
        .in("user_id", ids),

      db.from("crownlink_flyer_photos")
        .select("user_id,storage_path,updated_at")
        .in("user_id", ids),

      db.from("crownlink_event_dates")
        .select("event_date")
        .eq("id", match.event_date_id)
        .eq("event_id", match.event_id)
        .single(),

      db.from("crownlink_schedule_slots")
        .select("slot_time")
        .eq("id", match.schedule_slot_id)
        .eq("event_id", match.event_id)
        .eq("event_date_id", match.event_date_id)
        .single(),

      db.from("crownlink_events")
        .select("id,name")
        .eq("id", match.event_id)
        .single()
    ]);

  if (
    profiles.error ||
    photos.error ||
    date.error ||
    slot.error ||
    event.error
  ) {
    throw new Error("Unable to load complete battle information.");
  }

  function creator(userId: string) {
    const profile = profiles.data?.find(
      row => row.user_id === userId
    );

    const photo = photos.data?.find(
      row => row.user_id === userId
    );

    return {
      userId,
      username: profile?.tiktok_username
        ? "@" + profile.tiktok_username.replace(/^@+/, "")
        : "",
      displayName: profile?.display_name || "",
      photoPath: photo?.storage_path || null,
      photoUpdatedAt: photo?.updated_at || null
    };
  }

  const one = creator(match.creator_one_id);
  const two = creator(match.creator_two_id);

  const rawDate = date.data?.event_date;
  const rawTime = slot.data?.slot_time;

  if (!rawDate || !rawTime) {
    throw new Error("Battle has no assigned date or time.");
  }

  const formattedDate = new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC"
  }).format(new Date(`${rawDate}T12:00:00Z`));

  const [hour, minute] = rawTime.split(":").map(Number);

  if (
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    hour < 0 || hour > 23 ||
    minute < 0 || minute > 59
  ) {
    throw new Error("Invalid battle time.");
  }

  const formattedTime =
    `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ` +
    `${hour >= 12 ? "PM" : "AM"} ET`;

  const missing = [one, two]
    .filter(person => !person.photoPath || !person.username)
    .map(person => ({
      userId: person.userId,
      username: person.username || person.displayName,
      missingPicture: !person.photoPath,
      missingUsername: !person.username
    }));

  return {
    match,
    event: event.data,
    one,
    two,
    rawDate,
    rawTime,
    date: formattedDate,
    time: formattedTime,
    missing,
    ready: missing.length === 0
  };
}

export async function downloadBattlePicture(path: string) {
  const db = createAdminClient();

  const { data, error } = await db.storage
    .from("battle-photos")
    .download(path);

  if (error || !data) {
    throw new Error("Unable to retrieve battle picture.");
  }

  return Buffer.from(await data.arrayBuffer());
}
