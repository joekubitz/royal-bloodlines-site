import "./history-center.css";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";

export default async function CrownLinkResultsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q = "" } = await searchParams;
  const search = typeof q === "string" ? q.trim() : "";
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
    userRole.role !== "admin" ||
    userRole.status !== "active"
  ) {
    redirect("/bloodline-arena");
  }

  const adminSupabase = createAdminClient();

  const { data: events, error: eventsError } = await adminSupabase
    .from("crownlink_events")
    .select(`
      id,
      name,
      event_date,
      event_time,
      status,
      created_at
    `)
    .eq("status", "archived")
    .order("event_date", { ascending: false })
    .order("event_time", { ascending: false });

  if (eventsError) {
    console.error("ARCHIVED EVENTS ERROR:", eventsError);
  }

  const eventIds = (events ?? []).map((event) => event.id);

  let matches: {
    id: string;
    event_id: string;
    status: string;
  }[] = [];

  let attendance: {
    match_id: string;
    status: string;
  }[] = [];

  let results: {
    match_id: string;
    creator_one_score: number | null;
    creator_two_score: number | null;
  }[] = [];

  if (eventIds.length > 0) {
    const { data: matchData } = await adminSupabase
      .from("crownlink_matches")
      .select(`
        id,
        event_id,
        status
      `)
      .in("event_id", eventIds)
      .eq("status", "approved");

    matches = matchData ?? [];

    const matchIds = matches.map((match) => match.id);

    if (matchIds.length > 0) {
      const { data: attendanceData } = await adminSupabase
        .from("crownlink_match_attendance")
        .select(`
          match_id,
          status
        `)
        .in("match_id", matchIds);

      attendance = attendanceData ?? [];

      const { data: resultsData } = await adminSupabase
        .from("crownlink_match_results")
        .select(`
          match_id,
          creator_one_score,
          creator_two_score
        `)
        .in("match_id", matchIds);

      results = resultsData ?? [];
    }
  }

  const attendanceByMatch = new Map<string, typeof attendance>();

  for (const row of attendance) {
    const current = attendanceByMatch.get(row.match_id) ?? [];
    current.push(row);
    attendanceByMatch.set(row.match_id, current);
  }

  const resultsByMatch = new Map(
    results.map((result) => [result.match_id, result])
  );

  function formatDate(dateString: string) {
    const date = new Date(`${dateString}T12:00:00`);

    return date.toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  }

  const archive = (events ?? []).map((event) => {
    const eventMatches = matches.filter(
      (match) => match.event_id === event.id
    );

    let completed = 0;
    let noShows = 0;
    let replacements = 0;

    for (const match of eventMatches) {
      const records = attendanceByMatch.get(match.id) ?? [];
      const result = resultsByMatch.get(match.id);

      const hasNoShow = records.some(
        (row) => row.status === "no_show"
      );

      const hasReplacement = records.some(
        (row) => row.status === "replacement"
      );

      const attendanceComplete = records.filter(
        (row) => row.status !== "unmarked"
      ).length >= 2;

      const scoresComplete =
        result?.creator_one_score != null &&
        result?.creator_two_score != null;

      if (attendanceComplete && (scoresComplete || hasNoShow)) {
        completed++;
      }

      if (hasNoShow) noShows++;
      if (hasReplacement) replacements++;
    }

    return {
      ...event,
      battles: eventMatches.length,
      completed,
      noShows,
      replacements,
    };
  });

  const filtered = archive.filter((event) =>
    `${event.name} ${formatDate(event.event_date)}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <main className="rb-history-center">
      <header className="rb-history-header">
        <div>
          <p className="rb-history-eyebrow">Reporting &amp; Results</p>
          <h1>Event History</h1>
          <p>Review archived competitions and battle records.</p>
        </div>

        <Link
          href="/bloodline-arena/admin/events"
          className="rb-history-button"
        >
          Manage Events
        </Link>
      </header>

      <div className="rb-history-metrics">
        {[
          ["Archived events", archive.length],
          ["Archived battles", matches.length],
          ["No-show records", attendance.filter((row) => row.status === "no_show").length],
          ["Replacement records", attendance.filter((row) => row.status === "replacement").length],
        ].map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value.toLocaleString()}</strong>
          </div>
        ))}
      </div>

      {eventsError && (
        <p role="alert" className="rb-history-error">
          Unable to load the event archive.
        </p>
      )}

      <section className="rb-history-panel">
        <header>
          <h2>Event archive</h2>
          <p>Historical competition records and results.</p>
        </header>

        <form
          action="/bloodline-arena/admin/results"
          method="get"
          className="rb-history-search"
        >
          <input
            name="q"
            defaultValue={search}
            placeholder="Search archived events..."
            aria-label="Search archived events"
          />
          <button type="submit">Search</button>
          {search && (
            <Link href="/bloodline-arena/admin/results">
              Clear
            </Link>
          )}
          <span>{filtered.length} events</span>
        </form>

        {filtered.length === 0 ? (
          <div className="rb-history-empty">
            <h3>{search ? "No matching events" : "No archived events"}</h3>
            <p>
              {search
                ? "Try a different search."
                : "Events will appear here after they are archived."}
            </p>
          </div>
        ) : (
          <div className="rb-history-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Battles</th>
                  <th>Completed</th>
                  <th>No-shows</th>
                  <th>Replacements</th>
                  <th>Results</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((event) => (
                  <tr key={event.id}>
                    <td>
                      <strong>{event.name}</strong>
                      <small>{formatDate(event.event_date)}</small>
                    </td>
                    <td>{event.battles}</td>
                    <td>
                      {event.completed}/{event.battles}
                      {event.battles > 0 && (
                        <div className="rb-history-progress">
                          <div style={{
                            width: `${event.completed / event.battles * 100}%`,
                          }} />
                        </div>
                      )}
                    </td>
                    <td>{event.noShows}</td>
                    <td>{event.replacements}</td>
                    <td>
                      <Link
                        className="rb-history-link"
                        href={`/bloodline-arena/admin/results/${event.id}`}
                      >
                        View results →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
