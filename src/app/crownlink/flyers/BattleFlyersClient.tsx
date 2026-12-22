"use client";

import "./flyers-v2.css";
import { useEffect, useState } from "react";
import Link from "next/link";

type Match = {
  id: string;
  event: string;
  creatorOne: string;
  creatorTwo: string;
  ready: boolean;
};

export default function BattleFlyersClient() {
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<{
    url: string;
    filename: string;
  } | null>(null);

  useEffect(() => {
    fetch("/api/crownlink/flyers", { cache: "no-store" })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        setMatches(data.matches || []);
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview.url);
    };
  }, [preview]);

  async function openFlyer(match: Match) {
    setBusy(match.id);
    setError("");
    setPreview(null);

    try {
      const response = await fetch(
        `/api/crownlink/flyers?matchId=${encodeURIComponent(match.id)}`,
        { cache: "no-store" }
      );

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Flyer unavailable.");
      }

      const blob = await response.blob();

      const filename = response.headers
        .get("content-disposition")
        ?.match(/filename="([^"]+)"/)?.[1]
        || "battle-flyer.png";

      setPreview({
        url: URL.createObjectURL(blob),
        filename
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to open flyer.");
    } finally {
      setBusy("");
    }
  }

  function username(value: string) {
    return value ? `@${value.replace(/^@+/, "")}` : "Creator";
  }

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4 text-white">
      <Link href="/bloodline-arena" className="text-sm text-amber-400">
        ← Bloodline Arena
      </Link>

      <header>
        <p className="text-xs font-bold tracking-widest text-amber-400">
          ROYALS FLYER STUDIO
        </p>
        <h1 className="mt-2 text-3xl font-black">
          Battle Flyers
        </h1>
        <p className="mt-2 text-zinc-400">
          Download your personalized promotional artwork.
        </p>
      </header>

      {loading && <p>Loading your battles...</p>}

      {error && (
        <p className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-300">
          {error}
        </p>
      )}

      {preview && (
        <section className="space-y-4 rounded-2xl border border-amber-500/30 bg-zinc-950 p-4">
          <img
            src={preview.url}
            alt="Your battle flyer"
            className="mx-auto w-full max-w-xl rounded-xl"
          />

          <a
            href={preview.url}
            download={preview.filename}
            className="block rounded-xl bg-amber-400 p-4 text-center font-bold text-black"
          >
            Download Battle Flyer
          </a>
        </section>
      )}

      {!loading && !matches.length && !error && (
        <section className="rounded-2xl border border-white/10 bg-zinc-950 p-6">
          <h2 className="font-bold">No flyers available yet</h2>
          <p className="mt-2 text-sm text-zinc-400">
            Flyers appear when a published design is assigned to your approved battle.
          </p>
        </section>
      )}

      {matches.map(match => (
        <article
          key={match.id}
          className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-zinc-950 p-5"
        >
          <div>
            <p className="text-xs font-bold uppercase text-amber-400">
              {match.event}
            </p>
            <p className="mt-2 font-bold">
              {username(match.creatorOne)} vs {username(match.creatorTwo)}
            </p>
            <p className={`mt-2 text-xs font-bold ${
              match.ready ? "text-green-400" : "text-amber-400"
            }`}>
              {match.ready
                ? "Ready to generate"
                : "Waiting for creator profile pictures"}
            </p>
          </div>

          <button
            disabled={Boolean(busy) || !match.ready}
            onClick={() => openFlyer(match)}
            className="rounded-xl bg-amber-400 px-5 py-3 font-bold text-black disabled:opacity-50"
          >
            {!match.ready ? "Awaiting Pictures" : busy === match.id ? "Preparing..." : "View Flyer"}
          </button>
        </article>
      ))}
    </main>
  );
}
