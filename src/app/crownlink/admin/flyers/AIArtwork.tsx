"use client";

import { useEffect, useState } from "react";

const presets = [
  {
    name: "Royal Christmas",
    instructions: "Luxury royal Christmas theme, red velvet curtains, ornate gold jeweled circular portrait frames, purple and gold nameplates, Christmas trees, ornaments, presents and sparkling lights."
  },
  {
    name: "Royal Gold",
    instructions: "Black and metallic gold luxury royal theme, elaborate crowns, golden throne room, ornate portrait frames, cinematic spotlights and gold particles."
  },
  {
    name: "Fire & Ice",
    instructions: "Dramatic fire versus ice theme, glowing flames on the left, icy blue crystals on the right, cinematic lighting and premium metallic portrait frames."
  },
  {
    name: "Neon Showdown",
    instructions: "Electric purple and blue neon lighting, futuristic arena, dramatic stage lighting, glowing portrait frames and metallic typography."
  }
];

const field =
  "w-full rounded-lg border border-white/10 bg-black/40 px-3 py-3 text-sm text-white";

export default function AIArtwork({
  onUse
}: {
  onUse: (file: File) => void;
}) {
  const [title, setTitle] = useState("");
  const [theme, setTheme] = useState("Royal Christmas");
  const [instructions, setInstructions] =
    useState(presets[0].instructions);

  const [artwork, setArtwork] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!artwork) return;

    const url = URL.createObjectURL(artwork);
    setPreview(url);

    return () => URL.revokeObjectURL(url);
  }, [artwork]);

  const [usage, setUsage] = useState<{
    enabled: boolean;
    dailyLimit: number;
    monthlyLimit: number;
    dailyUsed: number;
    monthlyUsed: number;
    estimatedCost: number;
    history: {
      event_title: string;
      status: string;
      created_at: string;
    }[];
  } | null>(null);

  async function refreshUsage() {
    try {
      const response = await fetch(
        "/api/crownlink/admin/flyers/usage",
        { cache: "no-store" }
      );

      if (!response.ok) {
        setUsage(null);
        return;
      }

      setUsage(await response.json());
    } catch {
      setUsage(null);
    }
  }

  useEffect(() => {
    void refreshUsage();
  }, []);

  const limitReached = usage !== null && (
    !usage.enabled ||
    usage.dailyUsed >= usage.dailyLimit ||
    usage.monthlyUsed >= usage.monthlyLimit
  );

  async function generate() {
    if (!title.trim() || !instructions.trim()) {
      setError("Enter an event title and design instructions.");
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        "/api/crownlink/admin/flyers/artwork",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            title,
            theme,
            instructions
          })
        }
      );

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Generation failed.");
      }

      const blob = await response.blob();

      setArtwork(new File(
        [blob],
        "ai-flyer-artwork.jpg",
        { type: "image/jpeg" }
      ));

      setMessage("Artwork generated. Review it before using it.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Generation failed."
      );
    } finally {
      setBusy(false);
      void refreshUsage();
    }
  }

  return (
    <section className="space-y-5 rounded-2xl border border-amber-500/30 bg-zinc-950 p-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-amber-400">
          AI Creative Studio
        </p>

        <h2 className="mt-2 text-2xl font-bold">
          Create Your Battle Artwork
        </h2>

        <p className="mt-1 text-sm text-zinc-400">
          Describe your vision. AI creates the artwork.
          Flyer Studio handles the matchups.
        </p>
      </div>

      {usage ? (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-3">
            {[
              ["Today", `${usage.dailyUsed} / ${usage.dailyLimit}`],
              ["This Month", `${usage.monthlyUsed} / ${usage.monthlyLimit}`],
              ["Estimated Cost", `$${usage.estimatedCost.toFixed(2)}`]
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-white/10 bg-white/5 p-3">
                <p className="text-xs text-zinc-400">{label}</p>
                <p className="mt-1 text-xl font-bold text-amber-300">{value}</p>
              </div>
            ))}
          </div>

          {limitReached && (
            <p className="text-sm text-amber-400">
              AI artwork is disabled or the generation limit has been reached.
            </p>
          )}

          <details className="rounded-xl border border-white/10 p-3">
            <summary className="cursor-pointer text-sm font-semibold">
              Recent AI Usage
            </summary>

            <div className="mt-3 space-y-2">
              {usage.history.map((item, index) => (
                <div key={index} className="flex justify-between gap-3 border-b border-white/5 pb-2 text-xs">
                  <span>{item.event_title}</span>
                  <span className="text-zinc-400">{item.status}</span>
                  <span className="text-zinc-400">
                    {new Date(item.created_at).toLocaleString()}
                  </span>
                </div>
              ))}

              {!usage.history.length && (
                <p className="text-xs text-zinc-500">No recorded requests yet.</p>
              )}
            </div>
          </details>
        </div>
      ) : (
        <p className="text-xs text-zinc-400">
          AI usage controls are loading or unavailable.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <label className="block space-y-2">
            <span className="text-sm font-semibold">
              Event Title
            </span>

            <input
              className={field}
              placeholder="Clash Before Christmas"
              value={title}
              maxLength={120}
              onChange={e => setTitle(e.target.value)}
            />
          </label>

          <div className="space-y-2">
            <p className="text-sm font-semibold">
              Theme Presets
            </p>

            <div className="flex flex-wrap gap-2">
              {presets.map(preset => (
                <button
                  key={preset.name}
                  disabled={busy}
                  onClick={() => {
                    setTheme(preset.name);
                    setInstructions(preset.instructions);
                  }}
                  className={
                    "rounded-lg border px-3 py-2 text-xs font-semibold " +
                    (theme === preset.name
                      ? "border-amber-500 bg-amber-500/10 text-amber-300"
                      : "border-white/10 bg-white/5 text-zinc-300")
                  }
                >
                  {preset.name}
                </button>
              ))}
            </div>
          </div>

          <label className="block space-y-2">
            <span className="text-sm font-semibold">
              Design Instructions
            </span>

            <textarea
              className={field}
              rows={6}
              maxLength={3000}
              value={instructions}
              onChange={e => setInstructions(e.target.value)}
            />
          </label>

          <button
            disabled={busy || !title.trim() || limitReached || !usage}
            onClick={generate}
            className="w-full rounded-xl bg-amber-500 px-5 py-3 font-bold text-black disabled:opacity-40"
          >
            {busy ? "Creating Artwork..." : "Generate AI Artwork"}
          </button>

          <p className="text-xs text-zinc-500">
            Each generation uses the configured paid AI service.
            Generating individual matchup flyers does not require AI.
          </p>

          {error && (
            <p role="alert" className="text-sm text-red-400">
              {error}
            </p>
          )}

          {message && (
            <p role="status" className="text-sm text-green-400">
              {message}
            </p>
          )}
        </div>

        <div className="space-y-3">
          <div className="flex aspect-square items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-black/40">
            {preview ? (
              <img
                src={preview}
                alt="AI generated flyer artwork"
                className="h-full w-full object-contain"
              />
            ) : (
              <div className="p-6 text-center">
                <p className="text-5xl text-amber-400">✦</p>
                <p className="mt-3 text-sm text-zinc-400">
                  {busy
                    ? "AI is designing your artwork..."
                    : "Your generated artwork will appear here."}
                </p>
              </div>
            )}
          </div>

          {artwork && (
            <button
              disabled={busy}
              onClick={() => {
                onUse(artwork);
                setMessage("Artwork loaded into the designer.");
              }}
              className="w-full rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 font-bold text-amber-300"
            >
              Use Artwork in Designer
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
