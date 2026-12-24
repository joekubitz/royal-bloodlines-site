import "../member-center.css";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";

export default async function CrownLinkMatchmakingPage() {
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

  const adminSupabase = createAdminClient();

  const today = new Date().toISOString().split("T")[0];

  const { data: events } = await adminSupabase
    .from("crownlink_events")
    .select(`
      id,
      name,
      event_date,
      event_time,
      status
    `)
    .eq("status", "active")
    .gte("event_date", today)
    .order("event_date", { ascending: true })
    .order("event_time", { ascending: true });

  const { data: signups } = await adminSupabase
    .from("crownlink_event_signups")
    .select(`
      event_id,
      status
    `)
    .eq("user_id", user.id);

  const { data: matches } = await adminSupabase
    .from("crownlink_matches")
    .select(`
      id,
      event_id,
      creator_one_id,
      creator_two_id,
      status
    `)
    .or(
      `creator_one_id.eq.${user.id},creator_two_id.eq.${user.id}`
    )
    .in("status", ["suggested", "approved"]);

  function formatDate(dateString: string) {
    const date = new Date(`${dateString}T12:00:00`);

    return date.toLocaleDateString("en-US", {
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

  function getStatus(eventId: string) {
    const signup = signups?.find(
      (item) =>
        item.event_id === eventId &&
        item.status === "signed_up"
    );

    const match = matches?.find(
      (item) => item.event_id === eventId
    );

    if (match?.status === "approved") {
      return {
        type: "matched",
        label: "Matched",
        description:
          "Your matchup has been approved and is available in My Battles.",
        color: "#d9b15c",
        background: "rgba(201,151,50,0.07)",
        border: "rgba(201,151,50,0.24)",
      };
    }

    if (match?.status === "suggested") {
      return {
        type: "review",
        label: "Match Awaiting Approval",
        description:
          "Bloodline Arena found a potential matchup. An admin is reviewing it now.",
        color: "#e98322",
        background: "rgba(232,111,0,0.07)",
        border: "rgba(232,111,0,0.22)",
      };
    }

    if (signup) {
      return {
        type: "waiting",
        label: "Waiting for Match",
        description:
          "You are signed up and waiting for Bloodline Arena matchmaking.",
        color: "#d9b15c",
        background: "rgba(201,151,50,0.055)",
        border: "rgba(201,151,50,0.18)",
      };
    }

    return {
      type: "none",
      label: "Not Signed Up",
      description:
        "Sign up for this event before matchmaking begins.",
      color: "rgba(247,241,232,0.45)",
      background: "rgba(255,255,255,0.025)",
      border: "rgba(255,255,255,0.07)",
    };
  }


  const eventList = (events ?? []).map((event) => ({
    ...event,
    matchStatus: getStatus(event.id),
  }));

  const waiting = eventList.filter(
    (event) => event.matchStatus.type === "waiting"
  ).length;

  const reviewing = eventList.filter(
    (event) => event.matchStatus.type === "review"
  ).length;

  const matched = eventList.filter(
    (event) => event.matchStatus.type === "matched"
  ).length;

  return (
    <main className="rb-member-center rb-member-matchmaking">
      <header className="rb-mc-header">
        <div>
          <p className="rb-mc-eyebrow">Bloodline Arena</p>
          <h1>Matchmaking</h1>
          <p>Track your progress from registration to an approved matchup.</p>
        </div>
        <Link className="rb-mc-primary" href="/bloodline-arena/events">
          Browse Events
        </Link>
      </header>

      <div className="rb-mc-stats">
        {[
          ["Waiting for match", waiting],
          ["Awaiting approval", reviewing],
          ["Matched", matched],
        ].map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>

      <section className="rb-mc-panel">
        <div className="rb-mc-panel-heading">
          <h2>Active matchmaking</h2>
          <p>{eventList.length} upcoming events</p>
        </div>

        {eventList.length === 0 ? (
          <div className="rb-mc-empty">
            <div className="rb-mc-symbol">⚔</div>
            <h2>No active matchmaking</h2>
            <p>There are no upcoming Bloodline Arena events right now.</p>
            <Link href="/bloodline-arena/events" className="rb-mc-secondary">
              Browse Events
            </Link>
          </div>
        ) : (
          <div className="rb-mc-match-grid">
            {eventList.map((event) => (
              <article className="rb-mc-match-card" key={event.id}>
                <div className="rb-mc-card-top">
                  <h3>{event.name}</h3>
                  <span className={"rb-mc-status " + event.matchStatus.type}>
                    {event.matchStatus.label}
                  </span>
                </div>

                <p>{formatDate(event.event_date)} · {formatTime(event.event_time)}</p>

                <div className="rb-mc-status-description">
                  {event.matchStatus.description}
                </div>

                {event.matchStatus.type === "none" && (
                  <Link href="/bloodline-arena/events">
                    View Events →
                  </Link>
                )}

                {event.matchStatus.type === "matched" && (
                  <Link href="/bloodline-arena/battles">
                    View My Battle →
                  </Link>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="rb-mc-panel">
        <div className="rb-mc-panel-heading">
          <h2>How matchmaking works</h2>
          <p>Four steps to your next battle.</p>
        </div>
        <div className="rb-mc-process">
          {[
            ["Register", "Join an active event."],
            ["Matchmaking", "Compatible opponents are selected."],
            ["Approval", "Your matchup is reviewed."],
            ["Battle", "View your opponent in My Battles."],
          ].map(([title, description], index) => (
            <div key={title}>
              <span>{index + 1}</span>
              <h3>{title}</h3>
              <p>{description}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
