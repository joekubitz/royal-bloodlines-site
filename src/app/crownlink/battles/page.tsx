import "../member-operations.css";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";

export default async function CrownLinkMyBattlesPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const { view } = await searchParams;
  const filter = view === "upcoming" || view === "past" ? view : "all";
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/bloodline-arena/login");
  }

  const { data: userRole } = await supabase
    .from("user_roles")
    .select("role, status")
    .eq("user_id", user.id)
    .single();

  if (
    !userRole ||
    userRole.status !== "active" ||
    !["creator", "admin", "agent"].includes(userRole.role)
  ) {
    redirect("/bloodline-arena/login");
  }

  /*
   * Authentication and authorization are complete.
   * From here on, use the server-only admin client so we can
   * safely retrieve the opponent's public Bloodline Arena profile data.
   */
  const adminSupabase = createAdminClient();

  const { data: matches, error: matchesError } =
    await adminSupabase
      .from("crownlink_matches")
      .select(`
        id,
        event_id,
        creator_one_id,
        creator_two_id,
        status,
        approved_at,
        event_date_id,
        schedule_slot_id
      `)
      .eq("status", "approved")
      .or(
        `creator_one_id.eq.${user.id},creator_two_id.eq.${user.id}`
      )
      .order("approved_at", { ascending: true });

  if (matchesError) {
    console.error(
      "BLOODLINE ARENA MY BATTLES ERROR:",
      matchesError
    );
  }

  const eventIds = Array.from(
    new Set(
      (matches ?? []).map(
        (match) => match.event_id
      )
    )
  );

  const opponentIds = Array.from(
    new Set(
      (matches ?? []).map((match) =>
        match.creator_one_id === user.id
          ? match.creator_two_id
          : match.creator_one_id
      )
    )
  );

  let events: {
    id: string;
    name: string;
    event_date: string;
    event_time: string;
    status: string;
  }[] = [];

  // Resolve each match's assigned date and time, not the event start.
  const dateIds = Array.from(new Set((matches ?? [])
    .map((match) => match.event_date_id)
    .filter((id): id is string => Boolean(id))));
  const slotIds = Array.from(new Set((matches ?? [])
    .map((match) => match.schedule_slot_id)
    .filter((id): id is string => Boolean(id))));

  const dateMap = new Map<string, string>();
  const slotMap = new Map<string, string>();

  if (dateIds.length > 0) {
    const { data, error } = await adminSupabase
      .from("crownlink_event_dates")
      .select("id, event_date")
      .in("id", dateIds);
    if (error) console.error("BATTLE DATE LOOKUP ERROR:", error);
    for (const date of data ?? []) dateMap.set(date.id, date.event_date);
  }

  if (slotIds.length > 0) {
    const { data, error } = await adminSupabase
      .from("crownlink_schedule_slots")
      .select("id, slot_time")
      .in("id", slotIds);
    if (error) console.error("BATTLE SLOT LOOKUP ERROR:", error);
    for (const slot of data ?? []) slotMap.set(slot.id, slot.slot_time);
  }

  let profiles: {
    user_id: string;
    display_name: string | null;
    tiktok_username: string;
    diamond_level: number;
  }[] = [];

  let roles: {
    user_id: string;
    agency_id: string | null;
  }[] = [];

  if (eventIds.length > 0) {
    const { data: eventData } =
      await adminSupabase
        .from("crownlink_events")
        .select(`
          id,
          name,
          event_date,
          event_time,
          status
        `)
        .in("id", eventIds);

    events = eventData ?? [];
  }

  if (opponentIds.length > 0) {
    const { data: profileData } =
      await adminSupabase
        .from("crownlink_profiles")
        .select(`
          user_id,
          display_name,
          tiktok_username,
          diamond_level
        `)
        .in("user_id", opponentIds);

    profiles = profileData ?? [];

    const { data: roleData } =
      await adminSupabase
        .from("user_roles")
        .select(`
          user_id,
          agency_id
        `)
        .in("user_id", opponentIds);

    roles = roleData ?? [];
  }

  const agencyIds = Array.from(
    new Set(
      roles
        .map((role) => role.agency_id)
        .filter(
          (agencyId): agencyId is string =>
            Boolean(agencyId)
        )
    )
  );

  let agencies: {
    id: string;
    name: string;
  }[] = [];

  if (agencyIds.length > 0) {
    const { data: agencyData } =
      await adminSupabase
        .from("crownlink_agencies")
        .select("id, name")
        .in("id", agencyIds);

    agencies = agencyData ?? [];
  }

  const eventMap = new Map(
    events.map((event) => [
      event.id,
      event,
    ])
  );

  const profileMap = new Map(
    profiles.map((profile) => [
      profile.user_id,
      profile,
    ])
  );

  const roleMap = new Map(
    roles.map((role) => [
      role.user_id,
      role,
    ])
  );

  const agencyMap = new Map(
    agencies.map((agency) => [
      agency.id,
      agency.name,
    ])
  );

  function formatDate(dateString: string) {
    const date = new Date(
      `${dateString}T12:00:00`
    );

    return date.toLocaleDateString(
      "en-US",
      {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      }
    );
  }

  function formatTime(timeString: string) {
    const [hourString, minuteString] =
      timeString.split(":");

    let hour = Number(hourString);
    const minute =
      minuteString || "00";

    const suffix =
      hour >= 12 ? "PM" : "AM";

    hour = hour % 12 || 12;

    return `${hour}:${minute} ${suffix}`;
  }

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const battles = (matches ?? []).map((match) => {
    const event = eventMap.get(match.event_id);

    const opponentId = match.creator_one_id === user.id
      ? match.creator_two_id
      : match.creator_one_id;

    const opponent = profileMap.get(opponentId);
    const opponentRole = roleMap.get(opponentId);

    const agency = opponentRole?.agency_id
      ? agencyMap.get(opponentRole.agency_id) ?? "Unknown Agency"
      : "No Agency";

    const date = match.event_date_id
      ? dateMap.get(match.event_date_id)
      : undefined;

    const time = match.schedule_slot_id
      ? slotMap.get(match.schedule_slot_id)
      : undefined;

    return {
      id: match.id,
      eventName: event?.name ?? "Bloodline Arena Event",
      opponentName: opponent?.display_name?.trim() ||
        (opponent?.tiktok_username
          ? `@${opponent.tiktok_username}`
          : "Opponent"),
      username: opponent?.tiktok_username,
      diamonds: opponent?.diamond_level ?? 0,
      agency,
      date,
      time,
      period: !date
        ? "unscheduled"
        : date < today
          ? "past"
          : "upcoming",
    };
  });

  const upcoming = battles.filter(b => b.period === "upcoming");
  const past = battles.filter(b => b.period === "past");

  const visible = battles
    .filter(b => filter === "all" || b.period === filter)
    .sort((a, b) => {
      const priority = (period: string) =>
        period === "upcoming" ? 0 : period === "unscheduled" ? 1 : 2;

      const difference = priority(a.period) - priority(b.period);
      if (difference) return difference;

      const first = `${a.date ?? ""} ${a.time ?? ""}`;
      const second = `${b.date ?? ""} ${b.time ?? ""}`;

      return a.period === "past"
        ? second.localeCompare(first)
        : first.localeCompare(second);
    });

  return (
    <main className="rb-match-center">
      <header className="rb-member-heading">
        <div>
          <p className="rb-member-eyebrow">BLOODLINE ARENA</p>
          <h1>My Battles</h1>
          <p className="rb-member-description">
            Manage your approved matchups and competition schedule.
          </p>
        </div>
        <Link
          href="/bloodline-arena/flyers"
          className="rb-member-button"
        >
          Battle Flyers
        </Link>
      </header>

      <div className="rb-member-stats">
        {[
          ["Approved battles", battles.length],
          ["Upcoming battles", upcoming.length],
          ["Past battles", past.length],
        ].map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>

      {matchesError && (
        <p className="rb-member-error" role="alert">
          Unable to load your battles. Please try again.
        </p>
      )}

      <section className="rb-match-panel">
        <nav className="rb-match-tabs" aria-label="Battle filters">
          {[
            ["all", "All battles", battles.length],
            ["upcoming", "Upcoming", upcoming.length],
            ["past", "Past battles", past.length],
          ].map(([key, label, count]) => (
            <Link
              key={key}
              href={`/bloodline-arena/battles?view=${key}`}
              className={filter === key ? "is-active" : ""}
              aria-current={filter === key ? "page" : undefined}
            >
              {label} <span>{count}</span>
            </Link>
          ))}
        </nav>

        <div className="rb-match-list">
          {visible.length === 0 ? (
            <div className="rb-match-empty">
              <div className="rb-match-symbol">⚔</div>
              <h2>No {filter === "all" ? "" : filter + " "}battles</h2>
              <p>
                Your approved matchups will appear here.
              </p>
              <Link href="/bloodline-arena/events">
                Explore upcoming events →
              </Link>
            </div>
          ) : visible.map(battle => (
            <article className="rb-match-card" key={battle.id}>
              <header>
                <div>
                  <h2>{battle.eventName}</h2>
                  <p>
                    {battle.date
                      ? formatDate(battle.date)
                      : "Date not scheduled"}
                    {" · "}
                    {battle.time
                      ? formatTime(battle.time) + " ET"
                      : "Time not scheduled"}
                  </p>
                </div>
                <span className="rb-match-approved">Approved</span>
              </header>

              <div className="rb-match-opponent">
                <div className="rb-match-symbol">⚔</div>
                <div className="rb-match-identity">
                  <small>Your opponent</small>
                  <h3>{battle.opponentName}</h3>
                  {battle.username && <p>@{battle.username}</p>}
                </div>
                <div className="rb-match-diamonds">
                  <small>Typical diamonds</small>
                  <strong>{battle.diamonds.toLocaleString()}</strong>
                </div>
              </div>

              <details className="rb-match-details">
                <summary>Matchup details</summary>
                <div className="rb-match-detail-grid">
                  <div>
                    <small>Opponent agency</small>
                    <strong>{battle.agency}</strong>
                  </div>
                  <div>
                    <small>Schedule</small>
                    <strong>
                      {battle.period === "unscheduled"
                        ? "Awaiting schedule"
                        : battle.period === "past"
                          ? "Past battle"
                          : "Upcoming battle"}
                    </strong>
                  </div>
                </div>
                <p>
                  This matchup has been finalized by Bloodline Arena.
                </p>
              </details>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
