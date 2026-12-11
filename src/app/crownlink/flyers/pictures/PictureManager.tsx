"use client";

import { useEffect, useState } from "react";
import PictureUpload from "./PictureUpload";

type Creator = {
  userId: string;
  username: string | null;
  displayName: string | null;
  agency: string;
  hasPicture: boolean;
  updatedAt: string | null;
};

const endpoint = "/api/crownlink/flyers/pictures";

export default function PictureManager({ role }: { role: string }) {
  const [creators, setCreators] = useState<Creator[]>([]);
  const [search, setSearch] = useState("");
  const [agency, setAgency] = useState("");
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState("");
  const [page, setPage] = useState(1);

  async function load() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      const data = await response.json();

      if (!response.ok) throw new Error(data.error);
      setCreators(data.creators ?? []);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to load creators.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function viewPicture(creatorId: string) {
    setError("");

    try {
      const form = new FormData();
      form.append("creatorId", creatorId);
      form.append("action", "preview");

      const response = await fetch(endpoint, {
        method: "POST",
        body: form
      });

      const data = await response.json();

      if (!response.ok) throw new Error(data.error);
      setPreview(data.photo || "");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Preview failed.");
    }
  }

  const complete = creators.filter(c => c.hasPicture).length;
  const agencies = [...new Set(creators.map(c => c.agency))].sort();

  const filtered = creators.filter(c => {
    const text = `${c.username ?? ""} ${c.displayName ?? ""}`.toLowerCase();

    return text.includes(search.toLowerCase()) &&
      (!agency || c.agency === agency) &&
      (filter === "all" ||
        (filter === "ready" && c.hasPicture) ||
        (filter === "missing" && !c.hasPicture));
  }).sort((a, b) => (a.username ?? "").localeCompare(b.username ?? ""));

  const pages = Math.max(1, Math.ceil(filtered.length / 40));
  const current = Math.min(page, pages);
  const visible = filtered.slice((current - 1) * 40, current * 40);

  const field = "rounded-xl border border-white/10 bg-zinc-900 p-3 text-sm";

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 text-white">
      <a
        href={role === "admin"
          ? "/bloodline-arena/admin/flyers"
          : "/bloodline-arena/agent"}
        className="text-sm text-amber-400"
      >
        Back to Dashboard
      </a>

      <header>
        <p className="text-xs font-bold tracking-widest text-amber-400">
          ROYALS FLYER STUDIO
        </p>
        <h1 className="mt-2 text-3xl font-black">Battle Picture Manager</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Manage reusable creator pictures for automatic battle flyers.
        </p>
      </header>

      <section className="grid grid-cols-3 gap-3">
        {[
          ["Total Creators", creators.length, "text-white"],
          ["Pictures Ready", complete, "text-green-400"],
          ["Missing Pictures", creators.length - complete, "text-amber-400"]
        ].map(([label, value, color]) => (
          <div key={label} className="rounded-2xl border border-white/10 bg-zinc-950 p-4">
            <p className="text-xs text-zinc-400">{label}</p>
            <p className={`mt-2 text-3xl font-black ${color}`}>{value}</p>
          </div>
        ))}
      </section>

      <section className="rounded-2xl border border-white/10 bg-zinc-950 p-4">
        <div className="flex justify-between text-sm">
          <span>Picture Submission Progress</span>
          <span>{creators.length ? Math.round(complete / creators.length * 100) : 0}%</span>
        </div>
        <progress
          className="mt-3 h-3 w-full accent-amber-400"
          value={complete}
          max={Math.max(1, creators.length)}
        />
      </section>

      <div className="grid gap-3 md:grid-cols-4">
        <input
          className={field}
          placeholder="Search creators..."
          value={search}
          onChange={e => { setSearch(e.target.value); setPage(1); }}
        />
        <select className={field} value={agency}
          onChange={e => { setAgency(e.target.value); setPage(1); }}>
          <option value="">All Agencies</option>
          {agencies.map(a => <option key={a}>{a}</option>)}
        </select>
        <select className={field} value={filter}
          onChange={e => { setFilter(e.target.value); setPage(1); }}>
          <option value="all">All Pictures</option>
          <option value="ready">Pictures Ready</option>
          <option value="missing">Missing Pictures</option>
        </select>
        <button className={field} onClick={() => void load()}>
          Refresh
        </button>
      </div>

      {loading && <p className="text-zinc-400">Loading creators...</p>}
      {error && <p className="text-red-400">{error}</p>}

      <p className="text-sm text-zinc-400">
        {filtered.length} matching creators
      </p>

      <section className="space-y-2">
        {visible.map(c => (
          <article key={c.userId}
            className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/10 bg-zinc-950 p-4">
            <div>
              <p className="font-bold">
                {c.username ? "@" + c.username.replace(/^@+/, "") : c.displayName || "Unnamed creator"}
              </p>
              <p className="text-xs text-zinc-400">{c.agency}</p>
              <p className={`mt-1 text-xs ${c.hasPicture ? "text-green-400" : "text-amber-400"}`}>
                {c.hasPicture ? "Picture ready" : "Picture missing"}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {c.hasPicture && (
                <button
                  className="rounded-lg bg-white/10 px-3 py-2 text-xs"
                  onClick={() => void viewPicture(c.userId)}
                >
                  View Picture
                </button>
              )}
              <PictureUpload
                creatorId={c.userId}
                hasPicture={c.hasPicture}
                onSaved={load}
              />
            </div>
          </article>
        ))}
      </section>

      <div className="flex items-center justify-center gap-4">
        <button className={field} disabled={current <= 1}
          onClick={() => setPage(current - 1)}>Previous</button>
        <span className="text-sm">Page {current} of {pages}</span>
        <button className={field} disabled={current >= pages}
          onClick={() => setPage(current + 1)}>Next</button>
      </div>

      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-6">
          <div className="w-full max-w-lg space-y-4">
            <img src={preview} alt="Creator battle picture"
              className="mx-auto max-h-[75vh] rounded-xl object-contain" />
            <button className="w-full rounded-xl bg-amber-400 p-3 font-bold text-black"
              onClick={() => setPreview("")}>
              Close Preview
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
