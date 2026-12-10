"use client";

import { useEffect, useState } from "react";
import type { FlyerLayout } from "@/app/lib/flyers/flyer-layout";

type Template = {
  id: string;
  name: string;
  theme: string | null;
  status: string;
  layout: FlyerLayout;
  background_url: string | null;
};

type Event = {
  id: string;
  name: string;
  event_date: string;
  status: string;
};

type Setting = {
  event_id: string;
  template_id: string;
  auto_generate: boolean;
};

type Props = {
  layout: FlyerLayout;
  background?: File;
  onLoad: (layout: FlyerLayout, background: File) => void;
};

const field =
  "w-full rounded-lg border border-white/10 bg-zinc-900 px-3 py-2 text-sm text-white";

const button =
  "rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold hover:bg-white/10 disabled:opacity-40";

export default function TemplateLibrary({
  layout, background, onLoad
}: Props) {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [settings, setSettings] = useState<Setting[]>([]);
  const [selected, setSelected] = useState("");
  const [eventId, setEventId] = useState("");
  const [automatic, setAutomatic] = useState(false);

  useEffect(() => {
    setAutomatic(
      settings.find(s => s.event_id === eventId)?.auto_generate ?? false
    );
  }, [eventId, settings]);

  const [name, setName] = useState("");
  const [theme, setTheme] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const base = "/api/crownlink/admin/flyers";

  async function load() {
    const [a, b] = await Promise.all([
      fetch(`${base}/templates`, { cache: "no-store" }),
      fetch(`${base}/events`, { cache: "no-store" })
    ]);

    const [t, e] = await Promise.all([a.json(), b.json()]);

    if (!a.ok || !b.ok) {
      throw new Error(t.error || e.error || "Unable to load library.");
    }

    setTemplates(t.templates ?? []);
    setEvents(e.events ?? []);
    setSettings(e.settings ?? []);
  }

  useEffect(() => {
    load().catch(err => setError(err.message));
  }, []);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    setError("");

    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  }

  async function openTemplate(template: Template) {
    await run(async () => {
      if (!template.background_url) {
        throw new Error("Background unavailable. Refresh the library.");
      }

      const response = await fetch(template.background_url);

      if (!response.ok) {
        throw new Error("Unable to open background. Refresh the library.");
      }

      const blob = await response.blob();

      const file = new File([blob], "template.png", {
        type: "image/png"
      });

      onLoad(template.layout, file);
      setSelected(template.id);
      setName(template.name);
      setTheme(template.theme ?? "");
      setMessage("Template opened.");
    });
  }

  async function save(publish: boolean, copy = false) {
    await run(async () => {
      if (!name.trim()) throw new Error("Enter a template name.");
      if (!background) throw new Error("Upload background artwork.");

      const form = new FormData();

      form.append("name", name);
      form.append("theme", theme);
      form.append("layout", JSON.stringify(layout));
      form.append("status", publish ? "published" : "draft");
      form.append("background", background);

      if (selected && !copy) {
        form.append("id", selected);
      }

      const response = await fetch(`${base}/templates`, {
        method: "POST",
        body: form
      });

      const data = await response.json();

      if (!response.ok) throw new Error(data.error);

      setSelected(data.template.id);
      await load();
      setMessage(publish ? "Template published." : "Template saved.");
    });
  }

  async function assign() {
    await run(async () => {
      const response = await fetch(`${base}/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId,
          templateId: selected,
          autoGenerate: automatic
        })
      });

      const data = await response.json();

      if (!response.ok) throw new Error(data.error);

      await load();
      setMessage("Template assigned to event.");
    });
  }

  const active = templates.find(t => t.id === selected);

  return (
    <section className="space-y-5 rounded-2xl border border-amber-500/20 bg-zinc-950 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Template Library</h2>
          <p className="text-sm text-zinc-400">
            Save, publish and reuse your battle designs.
          </p>
        </div>

        <button
          className={button}
          disabled={busy}
          onClick={() => run(load)}
        >
          Refresh Library
        </button>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-3">
          <input
            className={field}
            placeholder="Template name"
            maxLength={120}
            value={name}
            onChange={e => setName(e.target.value)}
          />

          <input
            className={field}
            placeholder="Theme — Christmas, Royal, Halloween..."
            maxLength={120}
            value={theme}
            onChange={e => setTheme(e.target.value)}
          />

          <div className="flex flex-wrap gap-2">
            <button
              className={button}
              disabled={busy}
              onClick={() => save(false)}
            >
              Save Draft
            </button>

            <button
              className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-black disabled:opacity-40"
              disabled={busy}
              onClick={() => save(true)}
            >
              Publish Template
            </button>

            <button
              className={button}
              disabled={busy}
              onClick={() => save(false, true)}
            >
              Save as New Template
            </button>
          </div>

          <div className="border-t border-white/10 pt-4">
            <h3 className="mb-3 font-semibold">Assign to Event</h3>

            <select
              className={field}
              value={eventId}
              onChange={e => setEventId(e.target.value)}
            >
              <option value="">Select an event</option>
              {events.map(event => (
                <option key={event.id} value={event.id}>
                  {event.name} — {event.event_date}
                </option>
              ))}
            </select>

            <button
              className={`${button} mt-3`}
              disabled={busy || !eventId || active?.status !== "published"}
              onClick={assign}
            >
              Save Event Flyer Settings
            </button>

            <label className="mt-4 flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-4">
              <input
                type="checkbox"
                checked={automatic}
                disabled={busy || !eventId}
                onChange={e => setAutomatic(e.target.checked)}
                className="mt-1 accent-amber-500"
              />
              <span>
                <span className="block text-sm font-bold">
                  Automatically Generate Flyers
                </span>
                <span className="mt-1 block text-xs text-zinc-400">
                  Generate flyers for approved battles when automatic
                  processing is available. Both creators must have
                  battle pictures.
                </span>
              </span>
            </label>

            {eventId && settings.some(s => s.event_id === eventId) && (
              <p className="mt-2 text-xs text-amber-300">
                This event already has an assigned template.
              </p>
            )}
          </div>
        </div>

        <div className="grid max-h-[420px] grid-cols-2 gap-3 overflow-y-auto">
          {templates.map(template => (
            <button
              key={template.id}
              disabled={busy}
              onClick={() => openTemplate(template)}
              className={`overflow-hidden rounded-xl border text-left ${
                selected === template.id
                  ? "border-amber-500"
                  : "border-white/10"
              }`}
            >
              {template.background_url && (
                <img
                  src={template.background_url}
                  alt={template.name}
                  className="aspect-square w-full object-cover"
                />
              )}

              <div className="p-3">
                <p className="truncate text-sm font-bold">
                  {template.name}
                </p>
                <p className="mt-1 text-xs uppercase text-amber-400">
                  {template.status}
                </p>
              </div>
            </button>
          ))}

          {!templates.length && (
            <p className="col-span-2 py-8 text-center text-sm text-zinc-500">
              No saved templates yet.
            </p>
          )}
        </div>
      </div>

      {busy && <p className="text-sm text-zinc-400">Working...</p>}
      {message && <p role="status" className="text-sm text-green-400">{message}</p>}
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
    </section>
  );
}
