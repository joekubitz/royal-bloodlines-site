
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";

type Participant = {
  userId: string;
  name: string;
  agencyId: string | null;
  agencyName: string;
  registered: boolean;
  attended: boolean;
  isInstructor: boolean;
  minutes: number;
  connections: number;
  firstJoined: string | null;
  lastLeft: string | null;
  inRoom: boolean;
};

type AttendanceReport = {
  academyClass: {
    id: string;
    title: string;
    starts_at: string;
    ends_at: string;
    class_mode: string;
    status: string;
  };
  report: {
    registered: number;
    attended: number;
    absent: number;
    attendanceRate: number;
    averageMinutes: number;
  };
  participants: Participant[];
};

function formatDate(value: string | null) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleString([], {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatMinutes(value: number) {
  if (!Number.isFinite(value) || value <= 0) {
    return "0 sec";
  }

  if (value < 1) {
    return `${Math.round(value * 60)} sec`;
  }

  return `${value.toFixed(1)} min`;
}

function csvCell(value: unknown) {
  const text = String(value ?? "");

  // Prevent spreadsheet applications from executing
  // user-controlled values as formulas.
  const safe = /^[\s]*[=+\-@\t\r]/.test(text)
    ? `'${text}`
    : text;

  return `"${safe.replace(/"/g, '""')}"`;
}

export default function AcademyAttendancePage() {
  const params = useParams();

  const classId =
    typeof params.id === "string" ? params.id : "";

  const [data, setData] =
    useState<AttendanceReport | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [selectedAgency, setSelectedAgency] =
    useState("all");

  const loadReport = useCallback(async () => {
    if (!classId) {
      setError("Invalid classroom.");
      setLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      setError("");

      const response = await fetch(
        `/api/academy/classes/${classId}/attendance`,
        {
          cache: "no-store",
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error ?? "Unable to load attendance."
        );
      }

      setData(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load attendance."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [classId]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  // Build agency dropdown options from report participants.
  const agencies = useMemo(() => {
    const agencyMap = new Map<
      string,
      { id: string; name: string }
    >();

    for (const person of data?.participants ?? []) {
      const id = person.agencyId ?? "unassigned";

      if (!agencyMap.has(id)) {
        agencyMap.set(id, {
          id,
          name:
            person.agencyName ||
            "No Agency Assigned",
        });
      }
    }

    return [...agencyMap.values()].sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }, [data]);

  // Filter participants by their selected agency.
  const filteredParticipants = useMemo(() => {
    const participants = data?.participants ?? [];

    if (selectedAgency === "all") {
      return participants;
    }

    return participants.filter(
      (person) =>
        (person.agencyId ?? "unassigned") === selectedAgency
    );
  }, [data, selectedAgency]);

  // Show class-wide stats, or agency-specific stats
  // when an agency filter is selected.
  const displayedStats = useMemo(() => {
    if (!data) {
      return {
        registered: 0,
        attended: 0,
        absent: 0,
        attendanceRate: 0,
        averageMinutes: 0,
      };
    }

    if (selectedAgency === "all") {
      return data.report;
    }

    const registeredRows = filteredParticipants.filter(
      (person) => person.registered
    );

    const attendedRows = registeredRows.filter(
      (person) => person.attended
    );

    const registered = registeredRows.length;
    const attended = attendedRows.length;

    const totalMinutes = attendedRows.reduce(
      (total, person) => total + person.minutes,
      0
    );

    return {
      registered,
      attended,
      absent: Math.max(0, registered - attended),
      attendanceRate:
        registered > 0
          ? Math.round((attended / registered) * 100)
          : 0,
      averageMinutes:
        attended > 0
          ? Math.round(
              (totalMinutes / attended) * 100
            ) / 100
          : 0,
    };
  }, [data, selectedAgency, filteredParticipants]);

  function downloadCSV() {
    if (!data) return;

    const headers = [
      "Participant",
      "Agency",
      "Registered",
      "Attended",
      "Instructor",
      "Minutes",
      "Connections",
      "First Joined",
      "Last Left",
    ];

    const rows = filteredParticipants.map((person) => [
      person.name,
      person.agencyName,
      person.registered ? "Yes" : "No",
      person.attended ? "Yes" : "No",
      person.isInstructor ? "Yes" : "No",
      person.minutes,
      person.connections,
      person.firstJoined ?? "",
      person.lastLeft ?? "",
    ]);

    const csv = [
      headers.map(csvCell).join(","),
      ...rows.map((row) => row.map(csvCell).join(",")),
    ].join("\r\n");

    const blob = new Blob(["\uFEFF", csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");

    anchor.href = url;
    anchor.download =
      `royals-academy-attendance-${classId}` +
      (selectedAgency !== "all"
        ? `-${selectedAgency}`
        : "") +
      ".csv";

    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  return (
    <main className="min-h-screen bg-[#09090d] px-4 py-10 text-white">
      <div className="mx-auto max-w-7xl space-y-7">

        {/* Navigation and actions */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/crownlink/admin/academy"
            className="text-sm text-gray-400 transition hover:text-amber-400"
          >
            ← Back to Academy Admin
          </Link>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                setRefreshing(true);
                void loadReport();
              }}
              disabled={loading || refreshing}
              className="rounded-lg border border-white/20 bg-[#15151b] px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10 disabled:opacity-50"
            >
              {refreshing
                ? "Refreshing..."
                : "Refresh Report"}
            </button>

            <button
              type="button"
              onClick={downloadCSV}
              disabled={!data}
className="rounded-lg border border-amber-400 bg-amber-500 px-4 py-2 text-sm font-bold !text-black shadow-sm transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              ↓ Download CSV
            </button>
          </div>
        </div>

        {/* Report header */}
        <header className="rounded-2xl border border-amber-500/20 bg-gradient-to-r from-[#300b16] to-[#111015] p-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">
            Royals Academy
          </p>

          <h1 className="mt-2 text-3xl font-bold">
            Attendance Report
          </h1>

          {data && (
            <>
              <p className="mt-3 text-xl text-white">
                {data.academyClass.title}
              </p>

              <p className="mt-2 text-sm text-gray-400">
                {formatDate(data.academyClass.starts_at)}
                {" · "}
                <span className="capitalize">
                  {data.academyClass.class_mode}
                </span>
              </p>
            </>
          )}
        </header>

        {/* Error message */}
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-500/30 bg-red-950/30 p-4 text-red-200"
          >
            {error}
          </div>
        )}

        {loading ? (
          <p className="text-gray-400">
            Loading attendance report...
          </p>
        ) : data ? (
          <>
            {/* Summary statistics */}
            <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {[
                {
                  label: "Registered",
                  value: displayedStats.registered,
                },
                {
                  label: "Attended",
                  value: displayedStats.attended,
                },
                {
                  label: "Attendance Rate",
                  value: `${displayedStats.attendanceRate}%`,
                },
                {
                  label: "Average Attendance",
                  value: formatMinutes(
                    displayedStats.averageMinutes
                  ),
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl border border-white/10 bg-[#15151b] p-5"
                >
                  <p className="text-sm text-gray-400">
                    {stat.label}
                  </p>

                  <p className="mt-2 text-3xl font-bold text-amber-400">
                    {stat.value}
                  </p>
                </div>
              ))}
            </section>

            {/* Attendance table */}
            <section className="rounded-2xl border border-white/10 bg-[#15151b] p-6">

              {/* Agency filter */}
              <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold">
                    Participants
                  </h2>

                  <p className="mt-1 text-sm text-gray-400">
                    Attendance is calculated from LiveKit
                    connection records. Rejoined sessions
                    are added together.
                  </p>
                </div>

                <div className="w-full sm:w-64">
                  <label
                    htmlFor="academy-agency-filter"
                    className="mb-2 block text-sm font-medium text-gray-400"
                  >
                    Filter by Agency
                  </label>

                  <select
                    id="academy-agency-filter"
                    value={selectedAgency}
                    onChange={(event) =>
                      setSelectedAgency(event.target.value)
                    }
                    className="w-full rounded-lg border border-white/20 bg-[#202027] px-4 py-3 text-sm text-white outline-none focus:border-amber-500"
                  >
                    <option value="all">
                      All Agencies
                    </option>

                    {agencies.map((agency) => (
                      <option
                        key={agency.id}
                        value={agency.id}
                      >
                        {agency.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Filter results */}
              <p className="mb-4 text-xs text-gray-500">
                Showing {filteredParticipants.length} of{" "}
                {data.participants.length} participants
              </p>

              {data.participants.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 p-8 text-center text-gray-400">
                  No registration or attendance records yet.
                </div>
              ) : filteredParticipants.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 p-8 text-center text-gray-400">
                  No participants found for this agency.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[950px] text-left text-sm">
                    <thead className="border-b border-white/10 text-gray-400">
                      <tr>
                        <th className="px-3 py-3">
                          Participant
                        </th>
                        <th className="px-3 py-3">
                          Agency
                        </th>
                        <th className="px-3 py-3">
                          Status
                        </th>
                        <th className="px-3 py-3">
                          Time
                        </th>
                        <th className="px-3 py-3">
                          Joins
                        </th>
                        <th className="px-3 py-3">
                          First Join
                        </th>
                        <th className="px-3 py-3">
                          Last Leave
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-white/10">
                      {filteredParticipants.map((person) => (
                        <tr
                          key={person.userId}
                          className="transition hover:bg-white/[0.03]"
                        >
                          {/* Participant */}
                          <td className="px-3 py-4">
                            <p className="font-medium text-white">
                              {person.name}
                            </p>

                            <p className="mt-1 text-xs text-gray-500">
                              {person.isInstructor
                                ? "Instructor"
                                : person.registered
                                  ? "Registered Student"
                                  : "Other Participant"}
                            </p>
                          </td>

                          {/* Agency */}
                          <td className="px-3 py-4 text-gray-300">
                            {person.agencyName}
                          </td>

                          {/* Attendance status */}
                          <td className="px-3 py-4">
                            <span
                              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                                person.inRoom
                                  ? "bg-blue-500/10 text-blue-300"
                                  : person.attended
                                    ? "bg-green-500/10 text-green-300"
                                    : "bg-red-500/10 text-red-300"
                              }`}
                            >
                              {person.inRoom
                                ? "Connected"
                                : person.attended
                                  ? "Attended"
                                  : "Absent"}
                            </span>
                          </td>

                          {/* Total time */}
                          <td className="px-3 py-4 text-gray-300">
                            {person.attended
                              ? formatMinutes(person.minutes)
                              : "—"}
                          </td>

                          {/* Number of connections */}
                          <td className="px-3 py-4 text-gray-300">
                            {person.connections}
                          </td>

                          {/* First join */}
                          <td className="px-3 py-4 text-gray-300">
                            {formatDate(person.firstJoined)}
                          </td>

                          {/* Last leave */}
                          <td className="px-3 py-4 text-gray-300">
                            {formatDate(person.lastLeft)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Footer information */}
            <p className="text-xs leading-5 text-gray-500">
              Attendance indicates that a participant
              connected to the classroom. It does not
              automatically certify course completion.
              Instructor attendance is displayed separately
              from registered student attendance.
              Agency filters apply to the summary, table,
              and downloaded CSV file.
            </p>
          </>
        ) : null}
      </div>
    </main>
  );
}
