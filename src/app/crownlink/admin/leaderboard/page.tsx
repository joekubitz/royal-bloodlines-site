import "./competition-center.css";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";

type PageProps = {
  searchParams: Promise<{
    eventId?: string;
  }>;
};

type LeaderboardRow = {
  key: string;
  name: string;
  username: string;
  totalScore: number;
  battles: number;
};

export default async function CrownLinkLeaderboardPage({
  searchParams,
}: PageProps) {
  const params = await searchParams;
  const selectedEventId = params.eventId ?? "";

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

  const { data: events } = await adminSupabase
    .from("crownlink_events")
    .select("id, name, event_date, status")
    .order("event_date", { ascending: false });

  const selectedEvent =
    (events ?? []).find((event) => event.id === selectedEventId) ?? null;

  let leaderboard: LeaderboardRow[] = [];

  if (selectedEvent) {
    const { data: matches } = await adminSupabase
      .from("crownlink_matches")
      .select(`
        id,
        creator_one_id,
        creator_two_id,
        creator_one_score,
        creator_two_score
      `)
      .eq("event_id", selectedEvent.id)
      .eq("status", "approved");

    const matchIds = (matches ?? []).map((match) => match.id);

    if (matchIds.length > 0) {
      const { data: attendance } = await adminSupabase
        .from("crownlink_match_attendance")
        .select(`
          match_id,
          creator_id,
          status,
          replacement_user_id,
          replacement_name
        `)
        .in("match_id", matchIds);

      const scheduledCreatorIds = Array.from(
        new Set(
          (matches ?? []).flatMap((match) => [
            match.creator_one_id,
            match.creator_two_id,
          ])
        )
      );

      const allProfileIds = scheduledCreatorIds;

      let profiles: {
        user_id: string;
        display_name: string | null;
        tiktok_username: string;
      }[] = [];

      if (allProfileIds.length > 0) {
        const { data } = await adminSupabase
          .from("crownlink_profiles")
          .select(`
            user_id,
            display_name,
            tiktok_username
          `)
          .in("user_id", allProfileIds);

        profiles = data ?? [];
      }

      const profileMap = new Map(
        profiles.map((profile) => [profile.user_id, profile])
      );

      const attendanceMap = new Map(
        (attendance ?? []).map((row) => [
          `${row.match_id}:${row.creator_id}`,
          row,
        ])
      );

      const totals = new Map<string, LeaderboardRow>();

      function getProfileLabel(userId: string) {
        const profile = profileMap.get(userId);

        return {
          name:
            profile?.display_name?.trim() ||
            (profile?.tiktok_username
              ? `@${profile.tiktok_username}`
              : "Creator"),
          username: profile?.tiktok_username ?? "",
        };
      }

      function addScore(
        key: string,
        name: string,
        username: string,
        score: number
      ) {
        const existing = totals.get(key);

        if (existing) {
          existing.totalScore += score;
          existing.battles += 1;
          return;
        }

        totals.set(key, {
          key,
          name,
          username,
          totalScore: score,
          battles: 1,
        });
      }

      for (const match of matches ?? []) {
        const sides = [
          {
            creatorId: match.creator_one_id,
            score: match.creator_one_score,
          },
          {
            creatorId: match.creator_two_id,
            score: match.creator_two_score,
          },
        ];

        for (const side of sides) {
          if (
            side.score === null ||
            side.score === undefined ||
            !Number.isFinite(Number(side.score))
          ) {
            continue;
          }

          const attendanceRow = attendanceMap.get(
            `${match.id}:${side.creatorId}`
          );

          // Replacement battle scores are recorded separately but do not
          // count toward tournament standings until the rules are confirmed.
          // Neither the absent creator nor the replacement receives points.
          if (
            attendanceRow?.status === "no_show" ||
            attendanceRow?.status === "replacement"
          ) {
            continue;
          }

          const creator = getProfileLabel(side.creatorId);

          addScore(
            `user:${side.creatorId}`,
            creator.name,
            creator.username,
            Number(side.score)
          );
        }
      }

      leaderboard = Array.from(totals.values()).sort((a, b) => {
        if (b.totalScore !== a.totalScore) {
          return b.totalScore - a.totalScore;
        }

        if (b.battles !== a.battles) {
          return b.battles - a.battles;
        }

        return a.name.localeCompare(b.name);
      });
    }
  }

  function formatDate(dateString: string) {
    const date = new Date(`${dateString}T12:00:00`);

    return date.toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  }

  const leaders = leaderboard.slice(0, 3);
  const highestScore = Math.max(
    1,
    ...leaderboard.map((row) => row.totalScore)
  );

  const totalScore = leaderboard.reduce(
    (sum, row) => sum + row.totalScore,
    0
  );

  return (
    <main className="rb-competition-center">
      <header className="rb-competition-header">
        <div>
          <p className="rb-competition-eyebrow">
            Reporting &amp; Results
          </p>
          <h1>Event Leaderboard</h1>
          <p>Track creator rankings and competition performance.</p>
        </div>
        <Link
          href="/bloodline-arena/admin/results"
          className="rb-competition-secondary"
        >
          Event History
        </Link>
      </header>

      <form
        action="/bloodline-arena/admin/leaderboard"
        method="get"
        className="rb-competition-selector"
      >
        <label>
          <span>Select competition</span>
          <select
            name="eventId"
            defaultValue={selectedEventId}
            required
          >
            <option value="">Choose an event</option>
            {(events ?? []).map((event) => (
              <option key={event.id} value={event.id}>
                {event.name} — {formatDate(event.event_date)}
              </option>
            ))}
          </select>
        </label>
        <button type="submit">View Leaderboard</button>
      </form>

      {!selectedEvent ? (
        <section className="rb-competition-empty">
          <h2>Select a competition</h2>
          <p>Choose an event to view its creator standings.</p>
        </section>
      ) : (
        <>
          <div className="rb-competition-event">
            <div>
              <p className="rb-competition-eyebrow">Competition overview</p>
              <h2>{selectedEvent.name}</h2>
              <p>{formatDate(selectedEvent.event_date)}</p>
            </div>
            <span className="rb-competition-status">
              {selectedEvent.status}
            </span>
          </div>

          <div className="rb-competition-metrics">
            {[
              ["Ranked creators", leaderboard.length.toLocaleString()],
              ["Combined score", totalScore.toLocaleString()],
              ["Leading score", (leaderboard[0]?.totalScore ?? 0).toLocaleString()],
            ].map(([label, value]) => (
              <div key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>

          {leaderboard.length === 0 ? (
            <section className="rb-competition-empty">
              <h2>No recorded standings</h2>
              <p>Eligible battle scores will appear here once recorded.</p>
            </section>
          ) : (
            <>
              <h2 className="rb-competition-section-title">
                Leading creators
              </h2>

              <div className="rb-competition-leaders">
                {leaders.map((row, index) => (
                  <article
                    key={row.key}
                    className={`rb-competition-leader rank-${index + 1}`}
                  >
                    <div className="rb-competition-rank">
                      <span>RANK #{index + 1}</span>
                      <span aria-hidden="true">
                        {index === 0 ? "♛" : index === 1 ? "Ⅱ" : "Ⅲ"}
                      </span>
                    </div>
                    <h3>{row.name}</h3>
                    <p>{row.username ? `@${row.username}` : "Creator"}</p>
                    <strong>{row.totalScore.toLocaleString()}</strong>
                    <small>
                      Total score · {row.battles} scored battles
                    </small>
                  </article>
                ))}
              </div>

              <section className="rb-competition-panel">
                <header>
                  <h2>Score comparison</h2>
                  <p>Top {Math.min(5, leaderboard.length)} ranked creators</p>
                </header>
                <div className="rb-competition-chart">
                  {leaderboard.slice(0, 5).map((row) => (
                    <div key={row.key}>
                      <div className="rb-competition-chart-label">
                        <span>{row.name}</span>
                        <strong>{row.totalScore.toLocaleString()}</strong>
                      </div>
                      <div className="rb-competition-track">
                        <div
                          style={{
                            width: `${Math.max(0, row.totalScore / highestScore * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="rb-competition-panel">
                <header>
                  <h2>Competition standings</h2>
                  <p>{leaderboard.length} ranked creators</p>
                </header>
                <div className="rb-competition-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Rank</th>
                        <th>Creator</th>
                        <th>Scored battles</th>
                        <th>Total score</th>
                      </tr>
                    </thead>
                    <tbody>
                      {leaderboard.map((row, index) => (
                        <tr key={row.key}>
                          <td>
                            <span className={index < 3 ? "rb-competition-top-rank" : ""}>
                              #{index + 1}
                            </span>
                          </td>
                          <td>
                            <strong>{row.name}</strong>
                            {row.username && <small>@{row.username}</small>}
                          </td>
                          <td>{row.battles}</td>
                          <td><strong>{row.totalScore.toLocaleString()}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </>
      )}

      <p className="rb-competition-note">
        Rankings include eligible scheduled participants only.
        Replacement battle scores are excluded pending tournament
        rule confirmation.
      </p>
    </main>
  );
}
