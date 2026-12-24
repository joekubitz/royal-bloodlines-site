import "./team-events.css";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";

export default async function CrownLinkAgentEventsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const params = await searchParams;
  const view = params.view === "active" || params.view === "archived"
    ? params.view
    : "all";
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
    !["agent", "admin"].includes(userRole.role) ||
    userRole.status !== "active"
  ) {
    redirect("/bloodline-arena/login");
  }

  const adminSupabase = createAdminClient();

  const { data: creators, error: creatorsError } = await adminSupabase
    .from("crownlink_profiles")
    .select(`
      user_id,
      display_name,
      tiktok_username,
      diamond_level,
      profile_status
    `)
    .eq("agent_user_id", user.id)
    .eq("profile_status", "active");

  if (creatorsError) {
    console.error("BLOODLINE ARENA AGENT CREATORS ERROR:", creatorsError);
  }

  const creatorIds = creators?.map((creator) => creator.user_id) ?? [];

  let signups: {
    event_id: string;
    user_id: string;
    status: string;
  }[] = [];

  if (creatorIds.length > 0) {
    const { data, error } = await adminSupabase
      .from("crownlink_event_signups")
      .select(`
        event_id,
        user_id,
        status
      `)
      .in("user_id", creatorIds)
      .eq("status", "signed_up");

    if (error) {
      console.error("BLOODLINE ARENA AGENT SIGNUPS ERROR:", error);
    }

    signups = data ?? [];
  }

  const eventIds = Array.from(
    new Set(signups.map((signup) => signup.event_id))
  );

  let events: {
    id: string;
    name: string;
    description: string | null;
    prize_information: string | null;
    event_date: string;
    event_time: string;
    battle_interval_minutes: number | null;
    status: string;
  }[] = [];

  let eventDates: {
    id: string;
    event_id: string;
    event_date: string;
  }[] = [];

  let matches: {
    id: string;
    event_id: string;
    event_date_id: string;
    schedule_slot_id: string | null;
    creator_one_id: string;
    creator_two_id: string;
    status: string;
  }[] = [];

  let scheduleSlots: {
    id: string;
    event_id: string;
    event_date_id: string;
    slot_time: string;
  }[] = [];

  if (eventIds.length > 0) {
    const [
      { data: eventData, error: eventsError },
      { data: dateData, error: datesError },
      { data: matchData, error: matchesError },
      { data: slotData, error: slotsError },
    ] = await Promise.all([
      adminSupabase
        .from("crownlink_events")
        .select(`
          id,
          name,
          description,
          prize_information,
          event_date,
          event_time,
          battle_interval_minutes,
          status
        `)
        .in("id", eventIds)
        .order("event_date", { ascending: true }),

      adminSupabase
        .from("crownlink_event_dates")
        .select(`
          id,
          event_id,
          event_date
        `)
        .in("event_id", eventIds)
        .order("event_date", { ascending: true }),

      adminSupabase
        .from("crownlink_matches")
        .select(`
          id,
          event_id,
          event_date_id,
          schedule_slot_id,
          creator_one_id,
          creator_two_id,
          status
        `)
        .in("event_id", eventIds)
        .eq("status", "approved"),

      adminSupabase
        .from("crownlink_schedule_slots")
        .select(`
          id,
          event_id,
          event_date_id,
          slot_time
        `)
        .in("event_id", eventIds)
        .order("slot_time", { ascending: true }),
    ]);

    if (eventsError) {
      console.error("BLOODLINE ARENA AGENT EVENTS ERROR:", eventsError);
    }

    if (datesError) {
      console.error("BLOODLINE ARENA AGENT EVENT DATES ERROR:", datesError);
    }

    if (matchesError) {
      console.error("BLOODLINE ARENA AGENT MATCHES ERROR:", matchesError);
    }

    if (slotsError) {
      console.error("BLOODLINE ARENA AGENT SLOTS ERROR:", slotsError);
    }

    events = eventData ?? [];
    eventDates = dateData ?? [];
    matches = matchData ?? [];
    scheduleSlots = slotData ?? [];
  }

  const creatorMap = new Map(
    (creators ?? []).map((creator) => [creator.user_id, creator])
  );

  // Look up only opponents in approved matches involving this agent's team.
  // Do not expose unrelated creator profiles to the agent.
  const opponentIds = Array.from(
    new Set(
      matches
        .filter(
          (match) =>
            creatorIds.includes(match.creator_one_id) ||
            creatorIds.includes(match.creator_two_id)
        )
        .flatMap((match) => [match.creator_one_id, match.creator_two_id])
        .filter((id) => !creatorMap.has(id))
    )
  );

  const opponentMap = new Map<string, string>();

  if (opponentIds.length > 0) {
    const { data: opponents, error: opponentsError } = await adminSupabase
      .from("crownlink_profiles")
      .select("user_id, tiktok_username")
      .in("user_id", opponentIds);

    if (opponentsError) {
      console.error("BLOODLINE ARENA OPPONENT LOOKUP ERROR:", opponentsError);
    }

    for (const opponent of opponents ?? []) {
      opponentMap.set(opponent.user_id, opponent.tiktok_username ?? "");
    }
  }

  function formatDate(dateString: string) {
    return new Date(`${dateString}T12:00:00`).toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  }

  function formatTime(timeString: string) {
    const [hourString, minuteString] = timeString.split(":");
    let hour = Number(hourString);
    const minute = minuteString || "00";
    const suffix = hour >= 12 ? "PM" : "AM";
    hour = hour % 12 || 12;
    return `${hour}:${minute} ${suffix}`;
  }

  const eventRecords = events.map((event) => {
    const eventSignups = signups.filter(
      (signup) => signup.event_id === event.id
    );

    const teamIds = new Set(
      eventSignups.map((signup) => signup.user_id)
    );

    const teamCreators = Array.from(teamIds)
      .map((id) => creatorMap.get(id))
      .filter((creator) => creator !== undefined);

    const requiredDates = eventDates.filter(
      (date) => date.event_id === event.id
    );

    const schedule = matches
      .filter(
        (match) =>
          match.event_id === event.id &&
          (teamIds.has(match.creator_one_id) ||
            teamIds.has(match.creator_two_id))
      )
      .map((match) => {
        const date = eventDates.find(
          (item) => item.id === match.event_date_id
        );

        const slot = scheduleSlots.find(
          (item) => item.id === match.schedule_slot_id
        );

        const oneIsMine = teamIds.has(match.creator_one_id);
        const twoIsMine = teamIds.has(match.creator_two_id);

        const myCreatorId = oneIsMine
          ? match.creator_one_id
          : match.creator_two_id;

        const opponentId = oneIsMine
          ? match.creator_two_id
          : match.creator_one_id;

        return {
          id: match.id,
          date: date?.event_date,
          time: slot?.slot_time,
          creator: creatorMap.get(myCreatorId),
          opponent:
            creatorMap.get(opponentId)?.tiktok_username ??
            opponentMap.get(opponentId),
          bothOnTeam: oneIsMine && twoIsMine,
        };
      })
      .sort((a, b) =>
        (a.date || "").localeCompare(b.date || "") ||
        (a.time || "").localeCompare(b.time || "")
      );

    return { event, teamCreators, requiredDates, schedule };
  });

  const activeCount = events.filter(
    (event) => event.status !== "archived"
  ).length;

  const archivedCount = events.length - activeCount;

  const approvedBattles = eventRecords.reduce(
    (total, record) => total + record.schedule.length,
    0
  );

  const registeredCreators = new Set(
    signups.map((signup) => signup.user_id)
  ).size;

  const filteredEvents = eventRecords.filter(({ event }) =>
    view === "all" ||
    (view === "archived"
      ? event.status === "archived"
      : event.status !== "archived")
  );

  const tabs = [
    { id: "all", label: "All events", count: events.length },
    { id: "active", label: "Active", count: activeCount },
    { id: "archived", label: "Archived", count: archivedCount },
  ];

  return (
    <main className="rb-team-events">
      <header className="rb-te-heading">
        <div>
          <p className="rb-te-eyebrow">AGENT WORKSPACE</p>
          <h1>Team Events</h1>
          <p>Track your creators, event participation and approved battle schedules.</p>
        </div>
        <div className="rb-te-actions">
          <Link href="/bloodline-arena/agent">Agent Dashboard</Link>
          <Link className="rb-te-primary" href="/bloodline-arena/events">
            Browse Events
          </Link>
        </div>
      </header>

      {creatorsError && (
        <div className="rb-te-alert" role="alert">
          Unable to load your creator roster. Please refresh and try again.
        </div>
      )}

      <section className="rb-te-stats">
        {[
          ["Active team creators", creatorIds.length],
          ["Registered creators", registeredCreators],
          ["Team events", events.length],
          ["Approved battles", approvedBattles],
        ].map(([label, value]) => (
          <div className="rb-te-stat" key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </section>

      <section className="rb-te-directory">
        <div className="rb-te-panel-heading">
          <h2>Event participation</h2>
          <p>Events with registrations from your assigned creators.</p>
        </div>

        <nav className="rb-te-tabs" aria-label="Filter team events">
          {tabs.map((tab) => (
            <Link
              key={tab.id}
              href={`/bloodline-arena/agent/events?view=${tab.id}`}
              className={view === tab.id ? "is-active" : ""}
              aria-current={view === tab.id ? "page" : undefined}
            >
              {tab.label}<span>{tab.count}</span>
            </Link>
          ))}
        </nav>

        <div className="rb-te-event-list">
          {filteredEvents.length === 0 && (
            <div className="rb-te-empty">
              <span aria-hidden="true">◫</span>
              <h3>No events to display</h3>
              <p>No team event registrations match this view.</p>
              <Link href="/bloodline-arena/events">Browse available events</Link>
            </div>
          )}

          {filteredEvents.map(({ event, teamCreators, requiredDates, schedule }) => (
            <article className="rb-te-event" key={event.id}>
              <header className="rb-te-event-heading">
                <div>
                  <span className="rb-te-status">
                    {event.status === "archived" ? "Archived" : event.status}
                  </span>
                  <h3>{event.name}</h3>
                  <p>
                    {teamCreators.length} registered creators
                    {" · "}
                    {schedule.length} approved battles
                  </p>
                </div>
                <span className="rb-te-date">
                  {event.event_date ? formatDate(event.event_date) : "Date TBD"}
                </span>
              </header>

              <div className="rb-te-event-details">
                <div>
                  <h4>Participating creators</h4>
                  <div className="rb-te-chips">
                    {teamCreators.map((creator) => (
                      <span key={creator.user_id}>
                        @{creator.tiktok_username}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <h4>Required battle dates</h4>
                  <div className="rb-te-chips">
                    {requiredDates.map((date) => (
                      <span key={date.id}>{formatDate(date.event_date)}</span>
                    ))}
                    {!requiredDates.length && <p>Not posted yet</p>}
                  </div>
                </div>
              </div>

              <div className="rb-te-schedule-heading">
                <h4>Approved battle schedule</h4>
                <span>{schedule.length} battles</span>
              </div>

              {schedule.length === 0 ? (
                <div className="rb-te-schedule-empty">
                  Battle times have not been posted yet.
                </div>
              ) : (
                <div className="rb-te-table-wrap">
                  <table className="rb-te-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Time</th>
                        <th>Team creator</th>
                        <th>Opponent</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {schedule.map((battle) => (
                        <tr key={battle.id}>
                          <td>{battle.date ? formatDate(battle.date) : "Date TBD"}</td>
                          <td>{battle.time ? formatTime(battle.time) : "TBD"}</td>
                          <td>
                            <strong>
                              {battle.creator?.tiktok_username
                                ? `@${battle.creator.tiktok_username}`
                                : "Team creator"}
                            </strong>
                          </td>
                          <td>
                            {battle.opponent ? `@${battle.opponent}` : "Unavailable"}
                            {battle.bothOnTeam && <small>Same team</small>}
                          </td>
                          <td><span className="rb-te-approved">Approved</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
