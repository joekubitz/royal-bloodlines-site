import "../member-operations.css";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";
import EventSignupButton from "./EventSignupButton";
import EventUnavailableTimesSelector from "./EventUnavailableTimesSelector";
import {
  formatEasternDate,
  formatEasternTime,
  getEasternToday,
} from "@/app/lib/crownlink/time";

export default async function CrownLinkEventsPage({
  searchParams,
}: {
  searchParams: Promise<{ event?: string }>;
}) {
  const params = await searchParams;
  const selectedEvent =
    typeof params.event === "string" ? params.event : null;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    if (selectedEvent) {
      redirect(`/login?event=${encodeURIComponent(selectedEvent)}`);
    }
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
    !["creator", "agent", "admin"].includes(userRole.role)
  ) {
    redirect("/bloodline-arena/login");
  }

  const adminSupabase = createAdminClient();

  /*
   * Bloodline Arena uses Eastern Time across the
   * platform. Do not use toISOString() here,
   * because UTC can roll over to the next day
   * before Eastern Time does.
   */
  const today = getEasternToday();

  /*
   * Load active Bloodline Arena events.
   *
   * event_time is now treated as the
   * FIRST battle time.
   *
   * battle_interval_minutes controls
   * how far apart each battle begins.
   */
  const {
    data: allEvents,
    error: eventsError,
  } = await adminSupabase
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
    .eq("status", "active")
    .gte("event_date", today)
    .order("event_date", {
      ascending: true,
    })
    .order("event_time", {
      ascending: true,
    });

  const events = selectedEvent
    ? (allEvents ?? []).filter(event => event.id === selectedEvent)
    : allEvents;

  if (eventsError) {
    console.error(
      "BLOODLINE ARENA EVENTS ERROR:",
      eventsError
    );
  }

  /*
   * Load all required dates.
   */
  const {
    data: eventDates,
    error: eventDatesError,
  } = await adminSupabase
    .from("crownlink_event_dates")
    .select(`
      id,
      event_id,
      event_date
    `)
    .gte("event_date", today)
    .order("event_date", {
      ascending: true,
    });

  if (eventDatesError) {
    console.error(
      "BLOODLINE ARENA EVENT DATES ERROR:",
      eventDatesError
    );
  }

  /*
   * Load this creator's active event
   * signups.
   */
  const {
    data: signups,
    error: signupsError,
  } = await adminSupabase
    .from("crownlink_event_signups")
    .select(`
      event_id,
      status
    `)
    .eq("user_id", user.id)
    .eq("status", "signed_up");

  if (signupsError) {
    console.error(
      "BLOODLINE ARENA EVENT SIGNUPS ERROR:",
      signupsError
    );
  }

  const signedUpEventIds = new Set(
    signups?.map(
      (signup) => signup.event_id
    ) ?? []
  );

  /*
   * Load ONLY this creator's blocked
   * times.
   */
  const {
    data: unavailableTimes,
    error: unavailableTimesError,
  } = await adminSupabase
    .from(
      "crownlink_event_unavailable_times"
    )
    .select(`
      id,
      event_id,
      event_date_id,
      blocked_time
    `)
    .eq("user_id", user.id)
    .order("blocked_time", {
      ascending: true,
    });

  if (unavailableTimesError) {
    console.error(
      "BLOODLINE ARENA UNAVAILABLE TIMES ERROR:",
      unavailableTimesError
    );
  }
  /*
   * Load the real automatically
   * generated schedule times.
   */
  const {
    data: scheduleSlots,
    error: scheduleSlotsError,
  } = await adminSupabase
    .from("crownlink_schedule_slots")
    .select(`
      id,
      event_id,
      event_date_id,
      slot_time
    `)
    .order("slot_time", {
      ascending: true,
    });

  if (scheduleSlotsError) {
    console.error(
      "BLOODLINE ARENA SCHEDULE SLOTS ERROR:",
      scheduleSlotsError
    );
  }
  return (
    <main className="rb-member-operations rb-member-events"
      style={{
        minHeight: "100vh",
        background:
          "radial-gradient(circle at top, #4b0d12 0%, #180607 35%, #050505 75%)",
        color: "white",
        padding: "40px 20px",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 900,
          margin: "0 auto",
        }}
      >
        <header className="rb-member-heading">
          <div>
            <p className="rb-member-eyebrow">BLOODLINE ARENA</p>
            <h1>{selectedEvent ? "Event Registration" : "Upcoming Events"}</h1>
            <p className="rb-member-description">
              Explore competitions, register for events and manage your availability.
            </p>
          </div>
          <Link
            href="/bloodline-arena/battles"
            className="rb-member-button"
          >
            My Battles
          </Link>
        </header>

        {selectedEvent && (
          <div style={{ marginBottom: 20 }}>
            <Link
              href="/bloodline-arena/events"
              className="rb-member-button"
            >
              View All Upcoming Events
            </Link>
          </div>
        )}
        <div className="rb-member-stats">
          <div>
            <span>Upcoming events</span>
            <strong>{events?.length ?? 0}</strong>
          </div>
          <div>
            <span>Registered events</span>
            <strong>
              {events?.filter(event => signedUpEventIds.has(event.id)).length ?? 0}
            </strong>
          </div>
          <div>
            <span>Available to register</span>
            <strong>
              {events?.filter(event => !signedUpEventIds.has(event.id)).length ?? 0}
            </strong>
          </div>
        </div>

        {eventsError && (
          <p className="rb-member-error" role="alert">
            Events could not be loaded. Please try again.
          </p>
        )}

        {!events ||
        events.length === 0 ? (
          <div
            style={{
              padding: 26,
              borderRadius: 18,
              border:
                "1px solid rgba(211,163,60,0.2)",
              background:
                "rgba(20,10,10,0.75)",
              color:
                "rgba(255,255,255,0.5)",
            }}
          >
            {selectedEvent
              ? "This event is no longer available or could not be found."
              : "No upcoming Bloodline Arena events right now."}
          </div>
        ) : (
          <div
            style={{
              display: "grid",
              gap: 18,
            }}
          >
            {events.map((event) => {
              const requiredDates =
                eventDates?.filter(
                  (requiredDate) =>
                    requiredDate.event_id ===
                    event.id
                ) ?? [];

              const eventUnavailableTimes =
                unavailableTimes?.filter(
                  (item) =>
                    item.event_id ===
                    event.id
                ) ?? [];

              const eventScheduleSlots =
                scheduleSlots?.filter(
                  (slot) =>
                    slot.event_id ===
                    event.id
                ) ?? [];

              const isSignedUp =
                signedUpEventIds.has(
                  event.id
                );

              return (
                <div
                  className="rb-member-event-card"
                  key={event.id}
                  id={`event-${event.id}`}
                  style={{
                    padding: 24,
                    borderRadius: 18,
                    border:
                      "1px solid rgba(211,163,60,0.2)",
                    background:
                      "rgba(20,10,10,0.78)",
                  }}
                >
                  <p
                    style={{
                      margin: 0,
                      color: "#d3a33c",
                      fontSize: 11,
                      fontWeight: 800,
                      letterSpacing: 2,
                      textTransform:
                        "uppercase",
                    }}
                  >
                    <span className={isSignedUp
                      ? "rb-member-status registered"
                      : "rb-member-status"}>
                      {isSignedUp ? "Registered" : "Upcoming event"}
                    </span>
                  </p>

                  <h2
                    style={{
                      margin:
                        "8px 0 0",
                      fontSize: 23,
                      fontWeight: 900,
                    }}
                  >
                    {event.name}
                  </h2>

                  <p
                    style={{
                      margin:
                        "10px 0 0",
                      color:
                        "rgba(255,255,255,0.55)",
                      fontSize: 14,
                    }}
                  >
                    {formatEasternDate(event.event_date)}
                    {" · First battle at "}

                    {formatEasternTime(
                      event.event_time
                    )}
                    {" • "}
                    Every{" "}
                    {event.battle_interval_minutes ??
                      10}{" "}
                    minutes
                  </p>

                  <div
                    style={{
                      marginTop: 18,
                      padding: 16,
                      borderRadius: 14,
                      background:
                        "rgba(211,163,60,0.045)",
                      border:
                        "1px solid rgba(211,163,60,0.16)",
                    }}
                  >
                    <p
                      style={{
                        margin: 0,
                        color:
                          "#d3a33c",
                        fontSize: 10,
                        fontWeight: 900,
                        letterSpacing: 1.5,
                        textTransform:
                          "uppercase",
                      }}
                    >
                      Required Battle Dates
                    </p>

                    {requiredDates.length ===
                    0 ? (
                      <p
                        style={{
                          margin:
                            "9px 0 0",
                          color:
                            "rgba(255,255,255,0.4)",
                          fontSize: 13,
                        }}
                      >
                        Required dates have
                        not been posted yet.
                      </p>
                    ) : (
                      <div
                        style={{
                          display:
                            "flex",
                          flexWrap:
                            "wrap",
                          gap: 8,
                          marginTop: 12,
                        }}
                      >
                        {requiredDates.map(
                          (
                            requiredDate
                          ) => (
                            <div
                              key={
                                requiredDate.id
                              }
                              style={{
                                padding:
                                  "8px 11px",
                                borderRadius:
                                  999,
                                background:
                                  "rgba(0,0,0,0.22)",
                                border:
                                  "1px solid rgba(211,163,60,0.18)",
                                color:
                                  "rgba(255,255,255,0.8)",
                                fontSize: 12,
                                fontWeight: 700,
                              }}
                            >
                              {formatEasternDate(
                                requiredDate.event_date
                              )}
                            </div>
                          )
                        )}
                      </div>
                    )}

                    <p
                      style={{
                        margin:
                          "12px 0 0",
                        color:
                          "rgba(255,255,255,0.38)",
                        fontSize: 11,
                        lineHeight: 1.5,
                      }}
                    >
                      Signing up means you
                      are committing to one
                      battle on every
                      required date.
                    </p>
                  </div>

                  {event.description && (
                    <div
                      style={{
                        marginTop: 14,
                        padding: 16,
                        borderRadius: 14,
                        background:
                          "rgba(255,255,255,0.035)",
                        border:
                          "1px solid rgba(255,255,255,0.07)",
                      }}
                    >
                      <p
                        style={{
                          margin: 0,
                          color:
                            "rgba(255,255,255,0.4)",
                          fontSize: 10,
                          fontWeight: 900,
                          letterSpacing: 1.5,
                          textTransform:
                            "uppercase",
                        }}
                      >
                        About This Event
                      </p>

                      <p
                        style={{
                          margin:
                            "8px 0 0",
                          color:
                            "rgba(255,255,255,0.78)",
                          fontSize: 14,
                          lineHeight: 1.6,
                          whiteSpace:
                            "pre-wrap",
                        }}
                      >
                        {event.description}
                      </p>
                    </div>
                  )}

                  {event.prize_information && (
                    <div
                      style={{
                        marginTop: 14,
                        padding: 16,
                        borderRadius: 14,
                        background:
                          "rgba(211,163,60,0.06)",
                        border:
                          "1px solid rgba(211,163,60,0.18)",
                      }}
                    >
                      <p
                        style={{
                          margin: 0,
                          color:
                            "#d3a33c",
                          fontSize: 10,
                          fontWeight: 900,
                          letterSpacing: 1.5,
                          textTransform:
                            "uppercase",
                        }}
                      >
                        Prizes
                      </p>

                      <p
                        style={{
                          margin:
                            "8px 0 0",
                          color:
                            "rgba(255,255,255,0.85)",
                          fontSize: 14,
                          lineHeight: 1.6,
                          whiteSpace:
                            "pre-wrap",
                        }}
                      >
                        {
                          event.prize_information
                        }
                      </p>
                    </div>
                  )}

                  <div
                    style={{
                      marginTop: 18,
                    }}
                  >
                    <EventSignupButton
                      eventId={event.id}
                      initiallySignedUp={
                        isSignedUp
                      }
                    />
                  </div>

                  <EventUnavailableTimesSelector
                    eventId={event.id}
                    isSignedUp={
                      isSignedUp
                    }
                    requiredDates={
                      requiredDates
                    }
                    scheduleSlots={
                      eventScheduleSlots
                    }
                    unavailableTimes={
                      eventUnavailableTimes
                    }
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}