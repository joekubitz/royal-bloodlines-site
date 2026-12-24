
"use client";

import "../../../admin-reporting-v2.css";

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

  const [search, setSearch] = useState("");
  const [attendanceFilter, setAttendanceFilter] = useState("all");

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

  const attendanceTabs = [
    { value: "all", label: "All participants" },
    { value: "attended", label: "All attended" },
    { value: "absent", label: "Absent" },
    { value: "connected", label: "Connected" },
    { value: "instructors", label: "Instructors" },
  ];

  function matchesStatus(person: Participant, status: string) {
    switch (status) {
      case "attended":
        return person.attended;
      case "absent":
        return person.registered && !person.attended && !person.inRoom;
      case "connected":
        return person.inRoom;
      case "instructors":
        return person.isInstructor;
      default:
        return true;
    }
  }

  const visibleParticipants = filteredParticipants.filter((person) =>
    matchesStatus(person, attendanceFilter) &&
    [person.name, person.agencyName]
      .join(" ")
      .toLowerCase()
      .includes(search.trim().toLowerCase())
  );

  return (
    <main className="rb-report-workspace">
      <header className="rb-report-header">
        <div>
          <span className="rb-report-eyebrow">ROYALS ACADEMY / REPORTING</span>
          <h1>Attendance Center</h1>
          <p>Review classroom participation and attendance records.</p>
        </div>

        <div className="rb-report-actions">
          <Link href="/bloodline-arena/admin/academy" className="rb-report-button">
            Academy Admin
          </Link>
          <button
            type="button"
            className="rb-report-button"
            disabled={loading || refreshing}
            onClick={() => {
              setRefreshing(true);
              void loadReport();
            }}
          >
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
          <button
            type="button"
            className="rb-report-button is-primary"
            disabled={!data}
            onClick={downloadCSV}
          >
            Download CSV
          </button>
        </div>
      </header>

      {error && <div className="rb-report-error" role="alert">{error}</div>}

      {loading ? (
        <section className="rb-report-panel rb-report-empty">
          Loading attendance report...
        </section>
      ) : data ? (
        <>
          <section className="rb-report-panel rb-class-summary">
            <div>
              <span className="rb-report-eyebrow">CLASSROOM REPORT</span>
              <h2>{data.academyClass.title}</h2>
              <p>{formatDate(data.academyClass.starts_at)}</p>
            </div>
            <div className="rb-class-tags">
              <span>{data.academyClass.class_mode}</span>
              <span>{data.academyClass.status}</span>
            </div>
          </section>

          <div className="rb-attendance-metrics">
            {[
              { label: "Registered students", value: displayedStats.registered },
              { label: "Students attended", value: displayedStats.attended },
              { label: "Students absent", value: displayedStats.absent },
              { label: "Attendance rate", value: displayedStats.attendanceRate + "%" },
              { label: "Average attendance", value: formatMinutes(displayedStats.averageMinutes) },
            ].map((metric) => (
              <div className="rb-attendance-metric" key={metric.label}>
                <span>{metric.label}</span>
                <strong>{metric.value}</strong>
              </div>
            ))}
          </div>

          <section className="rb-report-panel rb-attendance-panel">
            <div className="rb-report-panel-heading">
              <h2>Participant directory</h2>
              <p>Attendance is calculated from LiveKit connections, including rejoined sessions.</p>
            </div>

            <div className="rb-attendance-tabs">
              {attendanceTabs.map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  aria-pressed={attendanceFilter === tab.value}
                  className={attendanceFilter === tab.value ? "is-active" : ""}
                  onClick={() => setAttendanceFilter(tab.value)}
                >
                  {tab.label}
                  <span>
                    {filteredParticipants.filter((person) =>
                      matchesStatus(person, tab.value)
                    ).length}
                  </span>
                </button>
              ))}
            </div>

            <div className="rb-attendance-controls">
              <label>
                <span>Search participants</span>
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search name or agency..."
                />
              </label>

              <label>
                <span>Agency</span>
                <select
                  value={selectedAgency}
                  onChange={(event) => setSelectedAgency(event.target.value)}
                >
                  <option value="all">All agencies</option>
                  {agencies.map((agency) => (
                    <option key={agency.id} value={agency.id}>
                      {agency.name}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                className="rb-report-button"
                onClick={() => {
                  setSearch("");
                  setSelectedAgency("all");
                  setAttendanceFilter("all");
                }}
              >
                Reset filters
              </button>
            </div>

            <div className="rb-attendance-count">
              Showing {visibleParticipants.length} of {data.participants.length} participants
            </div>

            <div className="rb-report-table-wrap">
              <table className="rb-report-table">
                <thead>
                  <tr>
                    <th>Participant</th>
                    <th>Agency</th>
                    <th>Status</th>
                    <th>Duration</th>
                    <th>Joins</th>
                    <th>Connection details</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleParticipants.map((person) => (
                    <tr key={person.userId}>
                      <td>
                        <strong>{person.name}</strong>
                        <small>
                          {person.isInstructor
                            ? "Instructor"
                            : person.registered
                              ? "Registered student"
                              : "Other participant"}
                        </small>
                      </td>
                      <td>{person.agencyName}</td>
                      <td>
                        <span className={
                          "rb-attendance-status " +
                          (person.inRoom
                            ? "is-connected"
                            : person.attended
                              ? "is-attended"
                              : "is-absent")
                        }>
                          {person.inRoom
                            ? "Connected"
                            : person.attended
                              ? "Attended"
                              : person.registered
                                ? "Absent"
                                : "Not attended"}
                        </span>
                      </td>
                      <td>{person.attended ? formatMinutes(person.minutes) : "—"}</td>
                      <td>{person.connections}</td>
                      <td>
                        <details>
                          <summary>View sessions</summary>
                          <small>First join: {formatDate(person.firstJoined)}</small>
                          <small>Last leave: {formatDate(person.lastLeft)}</small>
                        </details>
                      </td>
                    </tr>
                  ))}

                  {visibleParticipants.length === 0 && (
                    <tr>
                      <td colSpan={6}>
                        <div className="rb-report-empty">
                          <h3>
                            {data.participants.length
                              ? "No matching participants"
                              : "No attendance records yet"}
                          </h3>
                          <p>
                            {data.participants.length
                              ? "Try adjusting your search or filters."
                              : "Registration and classroom participation records will appear here."}
                          </p>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <footer className="rb-report-footer">
              Agency filters apply to summary statistics and CSV exports.
              Search and attendance tabs filter the directory only.
            </footer>
          </section>

          <section className="rb-report-panel rb-attendance-note">
            <h2>About this report</h2>
            <p>
              Attendance indicates that a participant connected to the classroom.
              It does not automatically certify course completion.
              Instructor attendance is displayed separately from registered student attendance.
            </p>
          </section>
        </>
      ) : null}
    </main>
  );
}
