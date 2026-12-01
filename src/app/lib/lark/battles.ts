import "server-only";

import { createAdminClient } from "@/app/supabase/admin";

export type BattleRecipient = {
  receiveId: string;
  receiveIdType: "open_id" | "chat_id";
  agentUserId: string | null;
  agencyId: string;
};

export async function loadLarkBattle(matchId: string) {
  const db = createAdminClient();

  const { data: match, error: matchError } = await db
    .from("crownlink_matches")
    .select("*")
    .eq("id", matchId)
    .single();

  if (matchError) throw matchError;

  const [eventResult, dateResult, slotResult, creatorResult] =
    await Promise.all([
      db.from("crownlink_events")
        .select("id, name, status")
        .eq("id", match.event_id)
        .single(),

      db.from("crownlink_event_dates")
        .select("id, event_id, event_date")
        .eq("id", match.event_date_id)
        .single(),

      db.from("crownlink_schedule_slots")
        .select("id, event_id, event_date_id, slot_time")
        .eq("id", match.schedule_slot_id)
        .single(),

      db.from("lark_battle_recipient_directory")
        .select("*")
        .in("creator_user_id", [
          match.creator_one_id,
          match.creator_two_id,
        ]),
    ]);

  for (const result of [
    eventResult,
    dateResult,
    slotResult,
    creatorResult,
  ]) {
    if (result.error) throw result.error;
  }

  const event = eventResult.data!;
  const date = dateResult.data!;
  const slot = slotResult.data!;

  if (
    date.event_id !== match.event_id ||
    slot.event_id !== match.event_id ||
    slot.event_date_id !== date.id
  ) {
    throw new Error("Invalid battle schedule relationship.");
  }

  const creators = creatorResult.data ?? [];

  const creatorOne = creators.find(
    c => c.creator_user_id === match.creator_one_id
  );

  const creatorTwo = creators.find(
    c => c.creator_user_id === match.creator_two_id
  );

  if (
    creators.length !== 2 ||
    !creatorOne ||
    !creatorTwo ||
    match.creator_one_id === match.creator_two_id
  ) {
    throw new Error("Battle creator profiles could not be uniquely resolved.");
  }

  const agencyIds = Array.from(
    new Set(
      creators
        .map(c => c.agency_id)
        .filter((id): id is string => Boolean(id))
    )
  );

  const recipients = new Map<string, BattleRecipient>();

  for (const creator of creators) {
    if (
      creator.agent_lark_open_id &&
      creator.agent_user_id &&
      creator.agency_id
    ) {
      recipients.set(
        `open_id:${creator.agent_lark_open_id}`,
        {
          receiveId: creator.agent_lark_open_id,
          receiveIdType: "open_id",
          agentUserId: creator.agent_user_id,
          agencyId: creator.agency_id,
        }
      );
    }
  }

  if (agencyIds.length) {
    const { data: groups, error: groupError } = await db
      .from("lark_battle_group_directory")
      .select("chat_id, agency_id")
      .in("agency_id", agencyIds);

    if (groupError) throw groupError;

    for (const group of groups ?? []) {
      recipients.set(`chat_id:${group.chat_id}`, {
        receiveId: group.chat_id,
        receiveIdType: "chat_id",
        agentUserId: null,
        agencyId: group.agency_id,
      });
    }
  }

  return {
    match,
    event,
    date,
    slot,
    creatorOne,
    creatorTwo,
    recipients: Array.from(recipients.values()),
    revision: [
      match.status,
      match.creator_one_id,
      match.creator_two_id,
      date.event_date,
      slot.slot_time,
    ].join(":"),
  };
}

export function formatBattleDate(date: string) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(new Date(`${date}T12:00:00Z`));
}

export function formatBattleTime(time: string) {
  const [hours, minutes] = time.split(":").map(Number);

  return (
    `${hours % 12 || 12}:` +
    `${String(minutes).padStart(2, "0")} ` +
    `${hours >= 12 ? "PM" : "AM"} ET`
  );
}
