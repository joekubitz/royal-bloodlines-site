import "server-only";

import { createHash } from "node:crypto";
import { createAdminClient } from "@/app/supabase/admin";
import {
  formatBattleDate,
  formatBattleTime,
} from "./battles";

export async function generateLarkNewEventMessage(
  eventId: string
) {
  const db = createAdminClient();

  const { data: event, error: eventError } = await db
    .from("crownlink_events")
    .select(`
      id,
      name,
      description,
      prize_information,
      event_time,
      status,
      registration_closed,
      battle_interval_minutes
    `)
    .eq("id", eventId)
    .maybeSingle();

  if (eventError) throw eventError;

  if (
    !event ||
    event.status !== "active" ||
    event.registration_closed
  ) {
    return null;
  }

  const { data: dates, error: dateError } = await db
    .from("crownlink_event_dates")
    .select("event_date")
    .eq("event_id", eventId)
    .order("event_date", { ascending: true });

  if (dateError) throw dateError;
  if (!dates?.length) return null;

  const todayParts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(new Date())
      .filter(part => part.type !== "literal")
      .map(part => [part.type, part.value])
  );

  const today =
    `${todayParts.year}-${todayParts.month}-${todayParts.day}`;

  const eventDates = Array.from(
    new Set(
      dates
        .map(date => date.event_date)
        .filter(date => date >= today)
    )
  );

  if (!eventDates.length) return null;

  const lines = [
    `👑 ${event.name}`,
    "",
    "A new Bloodline Arena event is open for registration!",
    "",
  ];

  if (event.description?.trim()) {
    lines.push(
      "📝 Event Information",
      event.description.trim(),
      ""
    );
  }

  lines.push("📅 Currently Scheduled Event Dates");

  for (const date of eventDates) {
    lines.push(`• ${formatBattleDate(date)}`);
  }

  lines.push(
    "",
    `🕒 First Battle: ${formatBattleTime(event.event_time)}`,
    `⏱️ Battle Interval: ${event.battle_interval_minutes} minutes`,
    ""
  );

  if (event.prize_information?.trim()) {
    lines.push(
      "🏆 Prize Information",
      event.prize_information.trim(),
      ""
    );
  }

  lines.push(
    "✅ Registration is currently open.",
    "",
    "Please encourage your creators to register.",
    "",
    "How to register:",
    "1. Log in to Royals Bloodline.",
    "2. Open Bloodline Arena.",
    "3. Select Events.",
    "4. Complete event registration.",
    "",
    "Check the website for the latest event details."
  );

  const title = "⚔️ New Battle Event Available!";
  const message = lines.join("\n").trim();
  const href = "/portal";

  if (
    Buffer.byteLength(
      title + "\n\n" + message,
      "utf8"
    ) > 12000
  ) {
    throw new Error("Event announcement exceeds message size limit.");
  }

  const revision = createHash("sha256")
    .update(JSON.stringify([
      eventId,
      title,
      message,
      href,
    ]))
    .digest("hex");

  return {
    eventId,
    title,
    message,
    href,
    revision,
  };
}
