import "server-only";

import { createAdminClient } from "@/app/supabase/admin";

export async function registerLarkNewEvent(
  eventId: string
) {
  const db = createAdminClient();

  const { data: settings, error: settingsError } = await db
    .from("lark_integration_settings")
    .select("enabled, configuration")
    .eq("feature_key", "battle_scheduling")
    .single();

  if (settingsError) throw settingsError;

  const config = settings.configuration ?? {};

  if (
    !settings.enabled ||
    config.new_event_announcements !== true
  ) {
    return { queued: false };
  }

  const { data: event, error: eventError } = await db
    .from("crownlink_events")
    .select("id, status, registration_closed")
    .eq("id", eventId)
    .single();

  if (eventError) throw eventError;

  if (
    event.status !== "active" ||
    event.registration_closed
  ) {
    return { queued: false };
  }

  const { error } = await db
    .from("lark_event_announcements")
    .insert({
      event_id: eventId,
      announcement_kind: "new_event",
      revision: "initial",
      status: "pending",
      next_attempt_at: new Date(
        Date.now() + 5 * 60 * 1000
      ).toISOString(),
    });

  if (error?.code === "23505") {
    return {
      queued: false,
      duplicate: true,
    };
  }

  if (error) throw error;

  return { queued: true };
}
