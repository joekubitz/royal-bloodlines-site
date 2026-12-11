"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/app/supabase/client";

type Report = {
  id: string;
  message_id: string;
  reason: string;
  status: string;
  created_at: string;
  reviewed_at?: string;
  evidence_body?: string;
  evidence_captured_at?: string;
  reporter_name?: string;
  sender_name?: string;
};

const statuses = [
  "pending",
  "reviewed",
  "dismissed",
  "resolved",
];

async function request<T>(
  endpoint: string,
  body?: Record<string, unknown>
): Promise<T> {
  const supabase = createClient();
  const { data } = await supabase.auth.getSession();

  if (!data.session) throw new Error("Session expired.");

  const response = await fetch(
    `/api/connect/manage${endpoint}`,
    {
      method: body ? "POST" : "GET",
      cache: "no-store",
      redirect: "error",
      headers: {
        Authorization: `Bearer ${data.session.access_token}`,
        "Content-Type": "application/json",
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    }
  );

  const result = await response.json();

  if (!response.ok || result.success !== true) {
    throw new Error(result.error || "Request failed.");
  }

  return result;
}

export default function ModerationWorkspace() {
  const [status, setStatus] = useState("pending");
  const [reports, setReports] = useState<Report[]>([]);
  const [selected, setSelected] = useState<Report | null>(null);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let cancelled = false;

    setLoading(true);
    setReports([]);
    setSelected(null);
    setNotes("");
    setError("");

    request<{ reports: Report[] }>(
      `?operation=reports&status=${status}`
    ).then(data => {
      if (!cancelled) setReports(data.reports || []);
    }).catch(error => {
      if (!cancelled) setError(error.message);
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });

    return () => { cancelled = true; };
  }, [status, revision]);

  async function moderate(action: string) {
    if (!selected || busy) return;

    if (
      action === "remove_message" &&
      !window.confirm("Remove this reported message?")
    ) return;

    setBusy(true);
    setError("");

    try {
      await request("", {
        action: "moderate",
        reportId: selected.id,
        moderationAction: action,
        notes: notes.trim() || null,
      });

      setSelected(null);
      setNotes("");
      setRevision(previous => previous + 1);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const actionable = selected &&
    ["pending", "reviewed"].includes(selected.status);

  return (
    <main className="min-h-screen bg-black p-4 text-white md:p-8">
      <div className="mx-auto max-w-7xl">
        <Link
          href="/portal/connect"
          className="text-sm text-amber-400"
        >
          ← Royals Connect
        </Link>

        <header className="my-8">
          <p className="text-xs font-bold tracking-widest text-amber-400">
            ADMINISTRATION / PRIVATE PREVIEW
          </p>
          <h1 className="mt-2 text-3xl font-black md:text-4xl">
            Moderation Center
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            Review reported content and protect the community.
          </p>
        </header>

        <div className="mb-6 flex flex-wrap gap-2">
          {statuses.map(item => (
            <button
              key={item}
              disabled={busy}
              onClick={() => setStatus(item)}
              className={`rounded-xl px-5 py-3 text-sm font-bold capitalize ${
                status === item
                  ? "bg-amber-500 text-black"
                  : "border border-white/10 bg-white/5"
              }`}
            >
              {item}
            </button>
          ))}

          <button
            disabled={busy || loading}
            onClick={() => setRevision(previous => previous + 1)}
            className="rounded-xl border border-white/10 px-4 text-sm"
          >
            Refresh
          </button>
        </div>

        {error && (
          <p role="alert" className="mb-4 rounded-xl bg-red-950/40 p-4 text-red-300">
            {error}
          </p>
        )}

        <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
          <section className="rounded-2xl border border-white/10 bg-zinc-950 p-4">
            <h2 className="mb-4 font-bold">
              Reports ({reports.length})
            </h2>

            {loading && <p className="text-zinc-500">Loading reports...</p>}

            {!loading && !error && reports.length === 0 && (
              <p className="py-12 text-center text-sm text-zinc-500">
                No reports in this category.
              </p>
            )}

            <div className="max-h-[65dvh] space-y-2 overflow-y-auto">
              {reports.map(report => (
                <button
                  key={report.id}
                  disabled={busy}
                  onClick={() => {
                    setSelected(report);
                    setNotes("");
                    setError("");
                  }}
                  className={`w-full rounded-xl border p-4 text-left ${
                    selected?.id === report.id
                      ? "border-amber-500/50 bg-amber-500/10"
                      : "border-white/5 bg-white/5"
                  }`}
                >
                  <p className="truncate font-bold">
                    {report.sender_name || "Reported member"}
                  </p>
                  <p className="mt-1 truncate text-sm text-zinc-400">
                    {report.reason}
                  </p>
                  <p className="mt-2 text-xs text-zinc-500">
                    {new Date(report.created_at).toLocaleString()}
                  </p>
                </button>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-white/10 bg-zinc-950 p-6">
            {!selected ? (
              <div className="py-24 text-center text-zinc-500">
                Select a report to review its evidence.
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-xl font-bold">Report details</h2>
                  <span className="rounded-full bg-white/10 px-3 py-1 text-xs capitalize">
                    {selected.status}
                  </span>
                </div>

                <div className="my-6 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl bg-white/5 p-4">
                    <p className="text-xs text-zinc-500">Reported member</p>
                    <p className="mt-1 font-bold">
                      {selected.sender_name || "Unavailable"}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/5 p-4">
                    <p className="text-xs text-zinc-500">Reported by</p>
                    <p className="mt-1 font-bold">
                      {selected.reporter_name || "Unavailable"}
                    </p>
                  </div>
                </div>

                <h3 className="mb-2 font-bold">Report reason</h3>
                <p className="mb-6 whitespace-pre-wrap break-words rounded-xl bg-white/5 p-4 text-sm">
                  {selected.reason}
                </p>

                <h3 className="mb-2 font-bold">Captured message evidence</h3>
                <div className="mb-6 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
                  <p className="whitespace-pre-wrap break-words text-sm">
                    {selected.evidence_body || "No text evidence available."}
                  </p>
                  {selected.evidence_captured_at && (
                    <p className="mt-4 text-xs text-zinc-500">
                      Captured {new Date(selected.evidence_captured_at).toLocaleString()}
                    </p>
                  )}
                </div>

                {selected.reviewed_at && (
                  <p className="mb-4 text-xs text-zinc-500">
                    Last reviewed {new Date(selected.reviewed_at).toLocaleString()}
                  </p>
                )}

                {actionable && (
                  <>
                    <label className="mb-2 block font-bold" htmlFor="moderation-notes">
                      Administrator notes
                    </label>
                    <textarea
                      id="moderation-notes"
                      value={notes}
                      disabled={busy}
                      maxLength={2000}
                      onChange={event => setNotes(event.target.value)}
                      placeholder="Document your moderation decision..."
                      className="min-h-28 w-full rounded-xl border border-white/10 bg-black p-4 text-sm"
                    />

                    <p className="mt-1 text-right text-xs text-zinc-500">
                      {notes.length}/2000
                    </p>

                    <div className="mt-6 grid gap-3 sm:grid-cols-2">
                      {[
                        ["review", "Mark reviewed"],
                        ["dismiss", "Dismiss report"],
                        ["resolve", "Resolve report"],
                        ["remove_message", "Remove message"],
                      ].map(([action, label]) => (
                        <button
                          key={action}
                          disabled={busy}
                          onClick={() => void moderate(action)}
                          className={`rounded-xl p-3 text-sm font-bold disabled:opacity-40 ${
                            action === "remove_message"
                              ? "border border-red-500/30 bg-red-950/40 text-red-300"
                              : "border border-white/10 bg-white/5"
                          }`}
                        >
                          {busy ? "Processing..." : label}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
