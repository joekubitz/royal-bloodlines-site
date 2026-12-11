"use client";

import { useEffect, useState } from "react";

type Completion = {
  id: string;
  class_title: string;
  attendance_percentage: number;
  required_percentage: number;
  status: string;
  completed_at: string | null;
};

type Certificate = {
  id: string;
  certificate_title: string;
  class_title: string;
  recipient_name: string;
  verification_code: string;
  issued_at: string;
  status: string;
  revoked_at: string | null;
};

type Badge = {
  id: string;
  badge_title: string;
  badge_description: string | null;
  class_title: string;
  earned_at: string;
};

type Learning = {
  completions: Completion[];
  certificates: Certificate[];
  badges: Badge[];
};

export default function AcademyLearning() {
  const [data, setData] = useState<Learning | null>(null);
  const [tab, setTab] = useState("overview");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      setLoading(true);
      setError("");

      try {
        const response = await fetch("/api/academy/learning", {
          cache: "no-store",
          signal: controller.signal,
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(result.error || "Unable to load learning history.");
        }

        setData(result);
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : "Unable to load achievements.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void load();
    return () => controller.abort();
  }, [refresh]);

  const completed = data?.completions.filter(
    item => Boolean(item.completed_at) && item.status === "completed"
  ) ?? [];

  const certificates = data?.certificates.filter(
    item => !item.revoked_at && item.status !== "revoked"
  ) ?? [];

  const badges = data?.badges ?? [];

  const card = "rounded-xl border border-white/10 bg-black/30 p-4";

  function date(value: string | null) {
    return value ? new Date(value).toLocaleDateString() : "Pending";
  }

  return (
    <section className="space-y-5 rounded-2xl border border-amber-500/20 bg-[#15151b] p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-amber-400">
            Your Education
          </p>
          <h2 className="mt-2 text-2xl font-bold">My Learning</h2>
          <p className="mt-1 text-sm text-gray-400">
            Track your training progress and achievements.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setRefresh(value => value + 1)}
          className="rounded-lg border border-white/15 px-4 py-2 text-sm"
        >
          Refresh
        </button>
      </div>

      {loading ? (
        <p className="text-gray-400">Loading your learning history...</p>
      ) : error ? (
        <p role="alert" className="text-red-300">{error}</p>
      ) : data ? (
        <>
          <div className="grid grid-cols-3 gap-3">
            {[
              ["Completed", completed.length],
              ["Certificates", certificates.length],
              ["Badges", badges.length],
            ].map(([label, count]) => (
              <div key={label} className={card}>
                <p className="text-2xl font-black text-amber-400">{count}</p>
                <p className="mt-1 text-xs text-gray-400">{label}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            {["overview", "history", "certificates", "badges"].map(item => (
              <button
                key={item}
                type="button"
                onClick={() => setTab(item)}
                className={`rounded-lg px-4 py-2 text-sm font-semibold capitalize ${
                  tab === item
                    ? "bg-amber-500 text-black"
                    : "border border-white/10 text-gray-300"
                }`}
              >
                {item}
              </button>
            ))}
          </div>

          {tab === "overview" && (
            <div className={card}>
              <h3 className="font-bold">Your Academy Journey</h3>
              <p className="mt-2 text-sm text-gray-400">
                Attend live classes and meet their attendance requirements
                to earn eligible certificates and training badges.
              </p>
            </div>
          )}

          {tab === "history" && (
            <div className="grid gap-3 md:grid-cols-2">
              {!data.completions.length && (
                <p className="text-sm text-gray-400">No learning history yet.</p>
              )}
              {data.completions.map(item => (
                <article key={item.id} className={card}>
                  <h3 className="font-bold">{item.class_title}</h3>
                  <p className="mt-2 text-sm capitalize text-amber-400">
                    {item.status.replaceAll("_", " ")}
                  </p>
                  <p className="mt-2 text-sm text-gray-400">
                    Attendance: {Number(item.attendance_percentage || 0).toFixed(1)}%
                  </p>
                  <p className="text-sm text-gray-400">
                    Required: {item.required_percentage}%
                  </p>
                  <p className="mt-2 text-xs text-gray-500">
                    {date(item.completed_at)}
                  </p>
                </article>
              ))}
            </div>
          )}

          {tab === "certificates" && (
            <div className="grid gap-3 md:grid-cols-2">
              {!certificates.length && (
                <p className="text-sm text-gray-400">No certificates earned yet.</p>
              )}
              {certificates.map(item => (
                <article key={item.id} className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-5">
                  <p className="text-xs uppercase tracking-widest text-amber-400">
                    Royals Academy Certificate
                  </p>
                  <h3 className="mt-3 text-lg font-bold">{item.certificate_title}</h3>
                  <p className="mt-2 text-gray-300">{item.recipient_name}</p>
                  <p className="mt-1 text-sm text-gray-400">{item.class_title}</p>
                  <p className="mt-3 text-xs text-gray-400">
                    Issued {date(item.issued_at)}
                  </p>
                  <p className="mt-3 break-all text-xs text-amber-300">
                    Verification: {item.verification_code}
                  </p>
                </article>
              ))}
            </div>
          )}

          {tab === "badges" && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {!badges.length && (
                <p className="text-sm text-gray-400">No training badges earned yet.</p>
              )}
              {badges.map(item => (
                <article key={item.id} className={card}>
                  <div className="text-3xl">🏅</div>
                  <h3 className="mt-3 font-bold">{item.badge_title}</h3>
                  <p className="mt-2 text-sm text-gray-400">
                    {item.badge_description || item.class_title}
                  </p>
                  <p className="mt-3 text-xs text-amber-400">
                    Earned {date(item.earned_at)}
                  </p>
                </article>
              ))}
            </div>
          )}
        </>
      ) : null}
    </section>
  );
}
