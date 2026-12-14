"use client";

import { useCallback, useEffect, useState } from "react";

type Schedule = {
  id: string;
  title: string;
  instructions: string;
  enabled: boolean;
  frequency: string;
  scheduled_time: string;
  weekday: number | null;
  budget_usd: number;
  next_run_at: string | null;
  last_run_at: string | null;
  last_error: string | null;
};

const days = [
  "Sunday", "Monday", "Tuesday", "Wednesday",
  "Thursday", "Friday", "Saturday"
];

const field =
  "w-full rounded-xl border border-neutral-700 bg-neutral-950 p-3 text-sm text-white";

const button =
  "rounded-xl border border-amber-600/40 bg-amber-500/10 px-4 py-2 text-sm font-medium text-amber-300 disabled:opacity-40";

function formatDate(value: string | null) {
  if (!value) return "Not scheduled";

  return new Date(value).toLocaleString("en-US", {
    timeZone: "America/Chicago",
    dateStyle: "medium",
    timeStyle: "short"
  }) + " CT";
}

export default function ScheduleManager() {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [schedulerEnabled, setSchedulerEnabled] = useState(false);
  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [frequency, setFrequency] = useState("daily");
  const [time, setTime] = useState("09:05");
  const [weekday, setWeekday] = useState("1");
  const [budget, setBudget] = useState("0.50");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/ai-assistant/schedules", {
        cache: "no-store"
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to load schedules");
      }

      setSchedules(data.schedules ?? []);
      setSchedulerEnabled(Boolean(data.schedulerEnabled));
    } catch {
      setMessage("Unable to load schedules.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function action(payload: Record<string, unknown>) {
    setBusy(true);
    setMessage("");

    try {
      const response = await fetch("/api/ai-assistant/schedules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Request failed");
      }

      if (payload.action === "create") {
        setTitle("");
        setInstructions("");
        setMessage("Schedule created in paused mode.");
      } else {
        setMessage("Schedule updated.");
      }

      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-5 rounded-2xl border border-amber-600/20 bg-neutral-900 p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-amber-300">
            Scheduled Task Center
          </h2>
          <p className="mt-1 text-sm text-neutral-400">
            Manage recurring AI assignments in Central Time.
          </p>
        </div>

        <button className={button} onClick={() => void load()}>
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {[
          ["Active schedules", schedules.filter(s => s.enabled).length],
          ["Paused schedules", schedules.filter(s => !s.enabled).length],
          ["Scheduler setting", schedulerEnabled ? "Enabled" : "Disabled"]
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-neutral-800 bg-black/30 p-4">
            <p className="text-xs text-neutral-400">{label}</p>
            <p className="mt-2 text-xl font-bold">{value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-amber-600/20 bg-amber-500/5 p-3 text-sm text-amber-200">
        Scheduled occurrences create drafts only.
        Administrator approval and manual launching are required.
        Pausing a schedule does not cancel existing assignments.
      </div>

      <form
        className="space-y-3 rounded-xl border border-neutral-800 p-4"
        onSubmit={event => {
          event.preventDefault();
          void action({
            action: "create",
            title,
            instructions,
            frequency,
            time,
            weekday: Number(weekday),
            budget: Number(budget)
          });
        }}
      >
        <h3 className="font-semibold">Create recurring assignment</h3>

        <input
          className={field}
          placeholder="Assignment name"
          aria-label="Assignment name"
          value={title}
          maxLength={120}
          required
          onChange={e => setTitle(e.target.value)}
        />

        <textarea
          className={field}
          placeholder="What should the AI assistant do?"
          aria-label="Assignment instructions"
          value={instructions}
          maxLength={8000}
          rows={4}
          required
          onChange={e => setInstructions(e.target.value)}
        />

        <div className="grid gap-3 md:grid-cols-4">
          <label className="space-y-1 text-sm">
            <span>Frequency</span>
            <select className={field} value={frequency}
              onChange={e => setFrequency(e.target.value)}>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
            </select>
          </label>

          <label className="space-y-1 text-sm">
            <span>Time (Central)</span>
            <input className={field} type="time" required
              value={time} onChange={e => setTime(e.target.value)} />
          </label>

          {frequency === "weekly" && (
            <label className="space-y-1 text-sm">
              <span>Day</span>
              <select className={field} value={weekday}
                onChange={e => setWeekday(e.target.value)}>
                {days.map((day, index) => (
                  <option key={day} value={index}>{day}</option>
                ))}
              </select>
            </label>
          )}

          <label className="space-y-1 text-sm">
            <span>Requested AI budget ($)</span>
            <input className={field} type="number"
              min="0.25" max="2" step="0.01" required
              value={budget} onChange={e => setBudget(e.target.value)} />
          </label>
        </div>

        <button className={button} disabled={busy} type="submit">
          Create paused schedule
        </button>
      </form>

      {message && (
        <p role="status" className="text-sm text-amber-300">{message}</p>
      )}

      {schedules.length === 0 && (
        <p className="text-sm text-neutral-400">No schedules created yet.</p>
      )}

      {schedules.map(schedule => (
        <div key={schedule.id}
          className="space-y-3 rounded-xl border border-neutral-800 bg-black/20 p-4">
          <div className="flex flex-wrap justify-between gap-2">
            <h3 className="font-semibold">{schedule.title}</h3>
            <span className={schedule.enabled ? "text-green-400" : "text-neutral-400"}>
              {schedule.enabled ? "Enabled" : "Paused"}
            </span>
          </div>

          <p className="text-sm text-neutral-400">
            {schedule.frequency === "weekly"
              ? `Weekly · ${days[schedule.weekday ?? 0]}`
              : "Daily"}
            {" · "}{schedule.scheduled_time.slice(0, 5)} CT
            {" · Requested budget $"}{Number(schedule.budget_usd).toFixed(2)}
          </p>

          <p className="whitespace-pre-wrap break-words text-sm">
            {schedule.instructions}
          </p>

          <p className="text-xs text-neutral-400">
            Next occurrence: {formatDate(schedule.next_run_at)}
          </p>

          <p className="text-xs text-neutral-400">
            Last occurrence: {formatDate(schedule.last_run_at)}
          </p>

          {schedule.last_error && (
            <p className="text-sm text-red-400">
              {schedule.last_error}
            </p>
          )}

          <button className={button} disabled={busy}
            onClick={() => void action({
              action: schedule.enabled ? "pause" : "enable",
              id: schedule.id
            })}>
            {schedule.enabled ? "Pause schedule" : "Enable schedule"}
          </button>
        </div>
      ))}
    </section>
  );
}
