
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

import AcademyLearning from "./AcademyLearning";

type AcademyClass = {
  id: string;
  title: string;
  description: string | null;
  agency_name: string;
  class_mode: "interactive" | "webinar";
  visibility: "agency" | "network";
  starts_at: string;
  ends_at: string;
  max_students: number | null;
};

type RegistrationResponse = {
  registrations?: string[];
  counts?: Record<string, number>;
  error?: string;
};

export default function RoyalsAcademyPage() {
  const [isAdmin, setIsAdmin] = useState(false);
  const [sharedClassId, setSharedClassId] = useState("");

  useEffect(() => {
    setSharedClassId(
      new URLSearchParams(window.location.search).get("class") ?? ""
    );
  }, []);
  const [classes, setClasses] = useState<AcademyClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [registeredIds, setRegisteredIds] = useState<string[]>([]);
  const [registrationCounts, setRegistrationCounts] = useState<
    Record<string, number>
  >({});

  const [processingId, setProcessingId] = useState<string | null>(null);
  const [registrationError, setRegistrationError] = useState("");
  const [registrationMessage, setRegistrationMessage] = useState("");

  const loadRegistrations = useCallback(async () => {
    const response = await fetch("/api/academy/registration", {
      cache: "no-store",
    });

    const data: RegistrationResponse = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error ?? "Unable to load registrations."
      );
    }

    setRegisteredIds(data.registrations ?? []);
    setRegistrationCounts(data.counts ?? {});
  }, []);

  useEffect(() => {
    let active = true;

    async function loadClasses() {
      try {
        const response = await fetch("/api/academy/catalog", {
          cache: "no-store",
        });

        if (response.status === 401) {
          const next = window.location.pathname + window.location.search;
          window.location.href =
            "/bloodline-arena/login?next=" + encodeURIComponent(next);
          return;
        }

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.error ?? "Unable to load classes."
          );
        }

        if (!active) return;

        const sharedClassId = new URLSearchParams(
          window.location.search
        ).get("class");

        const availableClasses: AcademyClass[] = data.classes ?? [];

        setClasses(
          sharedClassId
            ? availableClasses.filter(item => item.id === sharedClassId)
            : availableClasses
        );
        setIsAdmin(data.isAdmin === true);
        await loadRegistrations();
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load classes."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadClasses();

    return () => {
      active = false;
    };
  }, [loadRegistrations]);

  async function manageRegistration(
    classId: string,
    action: "register" | "cancel"
  ) {
    if (processingId !== null) return;

    setProcessingId(classId);
    setRegistrationError("");
    setRegistrationMessage("");

    try {
      const response = await fetch("/api/academy/registration", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          classId,
          action,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error ?? "Unable to update registration."
        );
      }

      // Immediately reflect successful changes.
      setRegisteredIds((current) =>
        action === "register"
          ? [...new Set([...current, classId])]
          : current.filter((id) => id !== classId)
      );

      setRegistrationMessage(
        action === "register"
          ? "You're successfully registered for this class!"
          : "Your class registration has been cancelled."
      );

      // Refresh registration and capacity counts.
      try {
        await loadRegistrations();
      } catch (refreshError) {
        console.error(
          "Unable to refresh Academy registration counts:",
          refreshError
        );
      }
    } catch (err) {
      setRegistrationError(
        err instanceof Error
          ? err.message
          : "Unable to update registration."
      );
    } finally {
      setProcessingId(null);
    }
  }

  return (
    <main className="min-h-screen bg-[#09090d] px-4 py-10 text-white">
      <div className="mx-auto max-w-6xl space-y-8">
        {/* Academy Header */}
        <header className="rounded-2xl border border-amber-500/20 bg-gradient-to-r from-[#300b16] to-[#111015] p-8">
          <p className="text-sm font-semibold uppercase tracking-widest text-amber-400">
            Royals Bloodline
          </p>

          <h1 className="mt-2 text-3xl font-bold">
            👑 Royals Academy
          </h1>

          <p className="mt-2 max-w-2xl text-gray-300">
            Learn new skills, grow as a creator, and attend
            live training sessions with creators and agents
            from across the Crown Link network.
          </p>
        </header>

        {!sharedClassId && <AcademyLearning />}

        {/* Available Classes */}
        <section>
          {registrationError && (
            <div
              role="alert"
              className="mb-5 rounded-xl border border-red-500/30 bg-red-950/30 p-4 text-red-200"
            >
              {registrationError}
            </div>
          )}

          {registrationMessage && (
            <div
              role="status"
              className="mb-5 rounded-xl border border-green-500/30 bg-green-950/30 p-4 text-green-200"
            >
              {registrationMessage}
            </div>
          )}

          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-2xl font-semibold">
                Upcoming Classes
              </h2>

              <p className="mt-1 text-sm text-gray-400">
                Explore available training opportunities.
              </p>
            </div>

            <span className="rounded-full border border-white/10 px-4 py-2 text-sm text-gray-300">
              {classes.length} Available
            </span>
          </div>

          {loading ? (
            <p className="text-gray-400">
              Loading available classes...
            </p>
          ) : error ? (
            <div
              role="alert"
              className="rounded-xl border border-red-500/30 bg-red-950/20 p-5 text-red-200"
            >
              {error}
            </div>
          ) : classes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-[#15151b] p-10 text-center">
              <div className="mb-3 text-4xl">🎓</div>

              <h3 className="text-lg font-semibold">
                No classes available yet
              </h3>

              <p className="mt-2 text-sm text-gray-400">
                Check back when new training sessions are published.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {classes.map((academyClass) => {
                const isRegistered = registeredIds.includes(
                  academyClass.id
                );

                const registeredCount =
                  registrationCounts[academyClass.id] ?? 0;

                const capacity = academyClass.max_students;

                const isFull =
                  capacity !== null &&
                  registeredCount >= capacity;

                const hasStarted =
                  new Date(academyClass.starts_at).getTime() <=
                  Date.now();

                const isProcessing =
                  processingId === academyClass.id;

                const capacityPercent =
                  capacity !== null && capacity > 0
                    ? Math.min(
                        100,
                        (registeredCount / capacity) * 100
                      )
                    : 0;

                const durationMinutes = Math.round(
                  (new Date(academyClass.ends_at).getTime() -
                    new Date(academyClass.starts_at).getTime()) /
                    60000
                );

                return (
                  <article
                    key={academyClass.id}
                    className="flex flex-col rounded-2xl border border-white/10 bg-[#15151b] p-6"
                  >
                    {/* Class Badges */}
                    <div className="flex flex-wrap gap-2">
                      <span className="rounded-full bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-400">
                        {academyClass.class_mode === "interactive"
                          ? "🎥 Interactive"
                          : "📡 Webinar"}
                      </span>

                      <span className="rounded-full bg-white/5 px-3 py-1 text-xs text-gray-300">
                        Network-Wide
                      </span>
                    </div>

                    {/* Class Information */}
                    <h3 className="mt-5 text-xl font-semibold">
                      {academyClass.title}
                    </h3>

                    <p className="mt-2 text-sm text-amber-400">
                      Hosted by {academyClass.agency_name}
                    </p>

                    <p className="mt-3 line-clamp-3 flex-1 text-sm leading-6 text-gray-400">
                      {academyClass.description ||
                        "Join this live Academy training session."}
                    </p>

                    {/* Schedule */}
                    <div className="mt-6 space-y-2 border-t border-white/10 pt-4 text-sm text-gray-300">
                      <p>
                        📅{" "}
                        {new Date(
                          academyClass.starts_at
                        ).toLocaleString([], {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </p>

                      <p>
                        ⏱️ {durationMinutes} minutes
                      </p>

                      <p>
                        👥 Capacity:{" "}
                        {capacity ?? "Unlimited"}
                      </p>
                    </div>

                    {/* Registration */}
                    <div className="mt-5 space-y-3">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-gray-400">
                          Registered Students
                        </span>

                        <span className="font-semibold">
                          {registeredCount} /{" "}
                          {capacity ?? "Unlimited"}
                        </span>
                      </div>

                      {capacity !== null && (
                        <div className="h-2 overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full bg-amber-500 transition-all"
                            style={{
                              width: `${capacityPercent}%`,
                            }}
                          />
                        </div>
                      )}

                      {isAdmin ? (
                        <div className="space-y-3">
                          <p className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-3 text-center text-sm text-amber-300">
                            Instructor Access · No registration required
                          </p>
                          {Date.now() >=
                            new Date(academyClass.starts_at).getTime() - 15 * 60 * 1000 &&
                            Date.now() < new Date(academyClass.ends_at).getTime() ? (
                            <Link
                              href={`/crownlink/academy/${academyClass.id}/room`}
                              className="block rounded-xl bg-amber-500 p-3 text-center font-bold text-black"
                            >
                              Join as Instructor
                            </Link>
                          ) : (
                            <p className="text-center text-sm text-gray-400">
                              Classroom opens 15 minutes before class.
                            </p>
                          )}
                        </div>
                      ) : isRegistered ? (
                        <>
                          <div className="rounded-xl border border-green-500/20 bg-green-500/10 p-3 text-center text-sm font-semibold text-green-300">
                            ✓ You&apos;re Registered!
                          </div>

                          <button
                            type="button"
                            disabled={
                              processingId !== null || hasStarted
                            }
                            onClick={() =>
                              manageRegistration(
                                academyClass.id,
                                "cancel"
                              )
                            }
                            className="w-full rounded-xl border border-red-500/30 px-4 py-3 text-sm font-semibold text-red-300 transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {isProcessing
                              ? "Processing..."
                              : "Cancel Registration"}
                          </button>

                         
{Date.now() >=
  new Date(academyClass.starts_at).getTime() -
    15 * 60 * 1000 &&
Date.now() <
  new Date(academyClass.ends_at).getTime() ? (
  <Link
    href={`/crownlink/academy/${academyClass.id}/room`}
    className="block w-full rounded-xl bg-amber-500 px-4 py-3 text-center font-bold text-black transition hover:bg-amber-400"
  >
    🎥 Join Live Classroom
  </Link>
) : (
  <div className="rounded-xl border border-white/10 p-3 text-center text-sm text-gray-400">
    🎥 Classroom opens 15 minutes before class
  </div>
)}

                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={
                            processingId !== null ||
                            isFull ||
                            hasStarted
                          }
                          onClick={() =>
                            manageRegistration(
                              academyClass.id,
                              "register"
                            )
                          }
                          className="w-full rounded-xl bg-amber-500 px-4 py-3 font-bold text-black transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {isProcessing
                            ? "Processing..."
                            : hasStarted
                              ? "Registration Closed"
                              : isFull
                                ? "Class Full"
                                : "Register for Class"}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Footer Navigation */}
        <div className="pt-4">
          <Link
            href="/crownlink"
            className="text-sm text-gray-400 transition hover:text-amber-400"
          >
            ← Back to Crown Link
          </Link>
        </div>
      </div>
    </main>
  );
}
