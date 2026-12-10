"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import JSZip from "jszip";
import PictureUpload from "@/app/crownlink/flyers/pictures/PictureUpload";

type Event = {
  id: string;
  name: string;
  event_date: string;
};

type Creator = {
  userId: string;
  username: string;
  hasPicture: boolean;
};

type Match = {
  id: string;
  one: Creator;
  two: Creator;
  ready: boolean;
};

type Setting = {
  event_id: string;
  template_id: string;
  auto_generate: boolean;
};

type Template = {
  id: string;
  name: string;
  status: string;
};

const base = "/api/crownlink/admin/flyers";

async function jsonRequest(url: string) {
  const response = await fetch(url, { cache: "no-store" });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Request failed.");
  }
  return data;
}

async function fetchFlyer(matchId: string) {
  const response = await fetch(
    `${base}/generate?matchId=${encodeURIComponent(matchId)}`,
    { cache: "no-store" }
  );

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Flyer generation failed.");
  }

  const filename = response.headers
    .get("content-disposition")
    ?.match(/filename="([^"]+)"/)?.[1]
    || `${matchId}.png`;

  return { blob: await response.blob(), filename };
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ProductionClient() {
  const [events, setEvents] = useState<Event[]>([]);
  const [settings, setSettings] = useState<Setting[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [eventId, setEventId] = useState("");
  const [revision, setRevision] = useState(0);

  function refreshPictures() {
    setPreview(null);
    setRevision(value => value + 1);
  }

  const [matches, setMatches] = useState<Match[]>([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [progress, setProgress] = useState(0);
  const [preview, setPreview] = useState<{
    url: string;
    filename: string;
    blob: Blob;
  } | null>(null);

  useEffect(() => {
    Promise.all([
      jsonRequest(`${base}/events`),
      jsonRequest(`${base}/templates`)
    ]).then(([eventData, templateData]) => {
      setEvents(eventData.events || []);
      setSettings(eventData.settings || []);
      setTemplates(templateData.templates || []);
    }).catch(e => setError(e.message));
  }, []);

  useEffect(() => {
    let cancelled = false;

    setMatches([]);
    setError("");
    setMessage("");

    if (!eventId) {
      setLoading(false);
      return;
    }

    setLoading(true);

    jsonRequest(`${base}/matches?eventId=${encodeURIComponent(eventId)}`)
      .then(data => {
        if (!cancelled) setMatches(data.matches || []);
      })
      .catch(e => {
        if (!cancelled) setError(e.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [eventId, revision]);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview.url);
    };
  }, [preview]);

  const assigned = settings.find(s => s.event_id === eventId);
  const template = templates.find(t => t.id === assigned?.template_id);
  const published = template?.status === "published";
  const ready = matches.filter(m => m.ready);

  async function generate(match: Match) {
    setBusy(true);
    setError("");
    setMessage("");

    try {
      const result = await fetchFlyer(match.id);
      setPreview({
        ...result,
        url: URL.createObjectURL(result.blob)
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Generation failed.");
    } finally {
      setBusy(false);
    }
  }

  async function generateAll() {
    if (!ready.length || !published) return;

    setBusy(true);
    setError("");
    setMessage("");
    setProgress(0);

    const zip = new JSZip();
    const failures: string[] = [];
    let completed = 0;

    try {
      for (const match of ready) {
        try {
          const result = await fetchFlyer(match.id);
          zip.file(result.filename, result.blob);
          completed++;
        } catch (e) {
          failures.push(
            `${match.one.username} vs ${match.two.username}: ` +
            (e instanceof Error ? e.message : "Failed")
          );
        }

        setProgress(
          Math.round((completed + failures.length) / ready.length * 100)
        );
      }

      if (completed) {
        if (failures.length) {
          zip.file("generation-errors.txt", failures.join("\n"));
        }

        const blob = await zip.generateAsync({ type: "blob" });

        const name = events.find(e => e.id === eventId)?.name
          || "battle-flyers";

        download(blob, name.replace(/[^a-zA-Z0-9_-]/g, "-") + ".zip");
      }

      setMessage(`${completed} of ${ready.length} flyers generated.`);

      if (failures.length) {
        setError(failures.join("\n"));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "ZIP creation failed.");
    } finally {
      setBusy(false);
    }
  }

  const button =
    "rounded-xl bg-amber-400 px-4 py-3 text-sm font-bold text-black disabled:opacity-40";

  function creatorName(person: Creator) {
    return person.username
      ? "@" + person.username.replace(/^@+/, "")
      : "Missing username";
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 text-white">
      <Link
        href="/bloodline-arena/admin/flyers"
        className="text-sm text-amber-400"
      >
        ← Flyer Studio
      </Link>


      <Link
        href="/bloodline-arena/flyers/pictures"
        className="inline-block rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm font-bold text-amber-400"
      >
        Manage Creator Battle Pictures
      </Link>

      <header>
        <p className="text-xs font-bold tracking-widest text-amber-400">
          ROYALS FLYER STUDIO
        </p>
        <h1 className="mt-2 text-3xl font-black">
          Event Flyer Production
        </h1>
        <p className="mt-2 text-sm text-zinc-400">
          Generate promotional flyers from approved battles.
        </p>
      </header>

      <section className="rounded-2xl border border-white/10 bg-zinc-950 p-5">
        <label className="text-sm font-bold">Select Event</label>

        <select
          value={eventId}
          disabled={busy}
          onChange={e => {
            setPreview(null);
            setEventId(e.target.value);
          }}
          className="mt-3 w-full rounded-xl border border-white/10 bg-zinc-900 p-3"
        >
          <option value="">Choose an event</option>
          {events.map(event => (
            <option key={event.id} value={event.id}>
              {event.name} — {event.event_date}
            </option>
          ))}
        </select>

        {eventId && (
          <p className={`mt-3 text-sm ${published ? "text-green-400" : "text-amber-400"}`}>
            {published
              ? `Published template: ${template.name}`
              : "Assign a published template in Flyer Studio first."}
          </p>
        )}
      </section>

      {eventId && (
        <section className="flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-zinc-950 p-4">
          <div>
            <p className="font-bold">Automatic Flyer Generation</p>
            <p className="mt-1 text-xs text-zinc-400">
              Managed through event settings in Flyer Studio.
            </p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${
            settings.find(s => s.event_id === eventId)?.auto_generate
              ? "bg-green-500/10 text-green-400"
              : "bg-zinc-800 text-zinc-400"
          }`}>
            {settings.find(s => s.event_id === eventId)?.auto_generate
              ? "Enabled"
              : "Disabled"}
          </span>
        </section>
      )}

      <section className="grid grid-cols-3 gap-3">
        {[
          ["Approved Battles", matches.length, "text-white"],
          ["Ready", ready.length, "text-green-400"],
          ["Needs Attention", matches.length - ready.length, "text-amber-400"]
        ].map(([label, count, color]) => (
          <div key={label} className="rounded-2xl border border-white/10 bg-zinc-950 p-4">
            <p className="text-xs text-zinc-400">{label}</p>
            <p className={`mt-2 text-3xl font-black ${color}`}>{count}</p>
          </div>
        ))}
      </section>

      <button
        className={`${button} w-full`}
        disabled={busy || loading || !published || !ready.length}
        onClick={generateAll}
      >
        Generate & Download All {ready.length} Ready Flyers
      </button>

      {busy && (
        <div className="space-y-2">
          <p className="text-sm text-zinc-400">Generating artwork...</p>
          <progress className="w-full" value={progress} max={100} />
        </div>
      )}

      {loading && <p>Loading approved battles...</p>}
      {message && <p className="text-green-400">{message}</p>}
      {error && <p className="whitespace-pre-wrap text-sm text-red-400">{error}</p>}

      {preview && (
        <section className="space-y-4 rounded-2xl border border-amber-500/30 bg-zinc-950 p-5">
          <h2 className="text-xl font-bold">Generated Flyer</h2>
          <img
            src={preview.url}
            alt="Generated battle flyer"
            className="mx-auto w-full max-w-xl rounded-xl"
          />
          <button
            className={button}
            onClick={() => download(preview.blob, preview.filename)}
          >
            Download PNG
          </button>
        </section>
      )}

      <section className="space-y-3">
        {matches.map(match => (
          <article
            key={match.id}
            className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-zinc-950 p-4"
          >
            <div>
              <p className="font-bold">
                {creatorName(match.one)} vs {creatorName(match.two)}
              </p>

              {match.ready ? (
                <p className="mt-1 text-xs text-green-400">
                  Ready to generate
                </p>
              ) : (
                <div className="mt-1 text-xs text-amber-400">
                  {!match.one.hasPicture && (
                    <p>{creatorName(match.one)} needs a battle picture</p>
                  )}
                  {!match.two.hasPicture && (
                    <p>{creatorName(match.two)} needs a battle picture</p>
                  )}
                  {match.one.hasPicture && match.two.hasPicture && (
                    <p>Check usernames and assigned schedule</p>
                  )}
                </div>
              )}
            </div>


            <div className="flex flex-wrap gap-3">
              {[match.one, match.two].map(person => (
                <div key={person.userId} className="space-y-1">
                  <p className="text-xs text-zinc-400">
                    {creatorName(person)}
                  </p>
                  <PictureUpload
                    creatorId={person.userId}
                    hasPicture={person.hasPicture}
                    disabled={busy || loading}
                    onSaved={refreshPictures}
                  />
                </div>
              ))}
            </div>

            <button
              className={button}
              disabled={busy || !published || !match.ready}
              onClick={() => generate(match)}
            >
              Generate Flyer
            </button>
          </article>
        ))}

        {eventId && !loading && !matches.length && (
          <p className="rounded-xl border border-white/10 p-5 text-zinc-400">
            No approved battles found for this event.
          </p>
        )}
      </section>
    </main>
  );
}
