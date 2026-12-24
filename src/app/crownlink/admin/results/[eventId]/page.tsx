import "../history-center.css";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";

type PageProps = {
  params: Promise<{
    eventId: string;
  }>;
};

export default async function CrownLinkEventResultsPage({
  params,
}: PageProps) {
  const { eventId } = await params;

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

  const { data: event } = await adminSupabase
    .from("crownlink_events")
    .select(`
      id,
      name,
      event_date,
      event_time,
      status
    `)
    .eq("id", eventId)
    .maybeSingle();

  if (!event) {
    notFound();
  }

  const { data: matches } = await adminSupabase
    .from("crownlink_matches")
    .select(`
      id,
      event_id,
      creator_one_id,
      creator_two_id,
      status,
      event_date_id,
      schedule_slot_id,
      created_at
    `)
    .eq("event_id", eventId)
    .eq("status", "approved")
    .order("created_at", { ascending: true });

  const matchIds = (matches ?? []).map((match) => match.id);

  const creatorIds = Array.from(
    new Set(
      (matches ?? []).flatMap((match) => [
        match.creator_one_id,
        match.creator_two_id,
      ])
    )
  );

  const eventDateIds = Array.from(
    new Set(
      (matches ?? [])
        .map((match) => match.event_date_id)
        .filter(Boolean)
    )
  ) as string[];

  const slotIds = Array.from(
    new Set(
      (matches ?? [])
        .map((match) => match.schedule_slot_id)
        .filter(Boolean)
    )
  ) as string[];

  let profiles: {
    user_id: string;
    display_name: string | null;
    tiktok_username: string;
  }[] = [];

  let eventDates: {
    id: string;
    event_date: string;
  }[] = [];

  let scheduleSlots: {
    id: string;
    slot_time: string;
  }[] = [];

  let attendance: {
    match_id: string;
    creator_id: string;
    status: string;
    replacement_user_id: string | null;
    replacement_name: string | null;
    admin_notes: string | null;
  }[] = [];

  let results: {
    match_id: string;
    creator_one_score: number | null;
    creator_two_score: number | null;
    score_screenshot_url: string | null;
    admin_notes: string | null;
  }[] = [];

  if (creatorIds.length > 0) {
    const { data } = await adminSupabase
      .from("crownlink_profiles")
      .select(`
        user_id,
        display_name,
        tiktok_username
      `)
      .in("user_id", creatorIds);

    profiles = data ?? [];
  }

  if (eventDateIds.length > 0) {
    const { data } = await adminSupabase
      .from("crownlink_event_dates")
      .select(`
        id,
        event_date
      `)
      .in("id", eventDateIds);

    eventDates = data ?? [];
  }

  if (slotIds.length > 0) {
    const { data } = await adminSupabase
      .from("crownlink_schedule_slots")
      .select(`
        id,
        slot_time
      `)
      .in("id", slotIds);

    scheduleSlots = data ?? [];
  }

  if (matchIds.length > 0) {
    const { data: attendanceData } = await adminSupabase
      .from("crownlink_match_attendance")
      .select(`
        match_id,
        creator_id,
        status,
        replacement_user_id,
        replacement_name,
        admin_notes
      `)
      .in("match_id", matchIds);

    attendance = attendanceData ?? [];

    const { data: resultsData } = await adminSupabase
      .from("crownlink_match_results")
      .select(`
        match_id,
        creator_one_score,
        creator_two_score,
        score_screenshot_url,
        admin_notes
      `)
      .in("match_id", matchIds);

    results = resultsData ?? [];
  }

  const profileMap = new Map(
    profiles.map((profile) => [profile.user_id, profile])
  );

  const eventDateMap = new Map(
    eventDates.map((date) => [date.id, date])
  );

  const slotMap = new Map(
    scheduleSlots.map((slot) => [slot.id, slot])
  );

  const attendanceMap = new Map(
    attendance.map((row) => [
      `${row.match_id}:${row.creator_id}`,
      row,
    ])
  );

  const resultMap = new Map(
    results.map((result) => [result.match_id, result])
  );

  function getCreator(userId: string) {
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

  function attendanceLabel(status?: string) {
    switch (status) {
      case "attended":
        return "Attended";
      case "no_show":
        return "No Show";
      case "replacement":
        return "Replacement";
      default:
        return "Unmarked";
    }
  }

  const battleRecords = (matches ?? []).map((match) => {
    const first = getCreator(match.creator_one_id);
    const second = getCreator(match.creator_two_id);

    const firstAttendance = attendanceMap.get(
      `${match.id}:${match.creator_one_id}`
    );

    const secondAttendance = attendanceMap.get(
      `${match.id}:${match.creator_two_id}`
    );

    const result = resultMap.get(match.id);

    const firstScore = result?.creator_one_score ?? null;
    const secondScore = result?.creator_two_score ?? null;

    const records = [firstAttendance, secondAttendance];

    const hasNoShow = records.some(
      (row) => row?.status === "no_show"
    );

    const hasReplacement = records.some(
      (row) => row?.status === "replacement"
    );

    const hasScores = firstScore !== null && secondScore !== null;

    const completed =
      records.every((row) => row && row.status !== "unmarked") &&
      (hasScores || hasNoShow);

    const matchDate = match.event_date_id
      ? eventDateMap.get(match.event_date_id)
      : undefined;

    const matchSlot = match.schedule_slot_id
      ? slotMap.get(match.schedule_slot_id)
      : undefined;

    return {
      id: match.id,
      first,
      second,
      firstAttendance,
      secondAttendance,
      firstScore,
      secondScore,
      hasNoShow,
      hasReplacement,
      hasScores,
      completed,
      result,
      date: matchDate
        ? formatDate(matchDate.event_date)
        : "Date not assigned",
      time: matchSlot
        ? formatTime(matchSlot.slot_time)
        : "Time not assigned",
    };
  });

  return (
    <main className="rb-history-center">
      <Link
        href="/bloodline-arena/admin/results"
        className="rb-history-link rb-history-back"
      >
        ← Event History
      </Link>

      <header className="rb-history-header">
        <div>
          <p className="rb-history-eyebrow">Event Report</p>
          <h1>{event.name}</h1>
          <p>{formatDate(event.event_date)}</p>
        </div>
        <span className="rb-history-status">{event.status}</span>
      </header>

      <div className="rb-history-metrics">
        {[
          ["Total battles", battleRecords.length],
          ["Completed", battleRecords.filter((row) => row.completed).length],
          ["Battles with no-shows", battleRecords.filter((row) => row.hasNoShow).length],
          ["Battles with replacements", battleRecords.filter((row) => row.hasReplacement).length],
        ].map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value.toLocaleString()}</strong>
          </div>
        ))}
      </div>

      <section className="rb-history-panel">
        <header>
          <h2>Battle results</h2>
          <p>{battleRecords.length} approved battles</p>
        </header>

        {battleRecords.length === 0 ? (
          <div className="rb-history-empty">
            <div className="rb-history-empty-icon">♛</div>
            <h3>No recorded battles</h3>
            <p>No approved battles were recorded for this event.</p>
          </div>
        ) : (
          <div className="rb-history-battle-list">
            {battleRecords.map((battle) => {
              const status = battle.hasNoShow
                ? "No Show"
                : battle.hasReplacement
                  ? "Replacement Used"
                  : battle.hasScores
                    ? "Results Recorded"
                    : "Needs Results";

              const participants = [
                {
                  creator: battle.first,
                  attendance: battle.firstAttendance,
                  score: battle.firstScore,
                  opponentScore: battle.secondScore,
                },
                {
                  creator: battle.second,
                  attendance: battle.secondAttendance,
                  score: battle.secondScore,
                  opponentScore: battle.firstScore,
                },
              ];

              return (
                <article
                  key={battle.id}
                  className="rb-history-battle"
                >
                  <div className="rb-history-battle-header">
                    <div>
                      <strong>{battle.date}</strong>
                      <small>{battle.time}</small>
                    </div>
                    <span className="rb-history-status">{status}</span>
                  </div>

                  <div className="rb-history-participants">
                    {participants.map((participant, index) => {
                      const leading =
                        !battle.hasNoShow &&
                        !battle.hasReplacement &&
                        participant.score !== null &&
                        participant.opponentScore !== null &&
                        participant.score > participant.opponentScore;

                      return (
                        <div
                          key={index}
                          className={`rb-history-participant${leading ? " is-leading" : ""}`}
                        >
                          <div>
                            <strong>{participant.creator.name}</strong>
                            {participant.creator.username && (
                              <small>@{participant.creator.username}</small>
                            )}
                            <small>
                              {attendanceLabel(participant.attendance?.status)}
                            </small>
                            {participant.attendance?.status === "replacement" && (
                              <small>
                                Replacement: {participant.attendance.replacement_name || "Recorded"}
                              </small>
                            )}
                          </div>
                          <div className="rb-history-score">
                            {leading && <small>Higher score</small>}
                            <strong>
                              {participant.score?.toLocaleString() ?? "—"}
                            </strong>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {(battle.result?.admin_notes ||
                    battle.firstAttendance?.admin_notes ||
                    battle.secondAttendance?.admin_notes ||
                    battle.result?.score_screenshot_url) && (
                    <details className="rb-history-battle-details">
                      <summary>Notes &amp; score evidence</summary>
                      {battle.result?.admin_notes && (
                        <p>Result notes: {battle.result.admin_notes}</p>
                      )}
                      {battle.firstAttendance?.admin_notes && (
                        <p>{battle.first.name}: {battle.firstAttendance.admin_notes}</p>
                      )}
                      {battle.secondAttendance?.admin_notes && (
                        <p>{battle.second.name}: {battle.secondAttendance.admin_notes}</p>
                      )}
                      {battle.result?.score_screenshot_url && (
                        <a
                          className="rb-history-link"
                          href={battle.result.score_screenshot_url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          View score screenshot →
                        </a>
                      )}
                    </details>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
