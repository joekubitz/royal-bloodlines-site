"use client";

import { useEffect, useState } from "react";

const options = [
  {
    key: "agent_dms",
    title: "Private Agent DMs",
    description: "Notify staff about their assigned creators.",
  },
  {
    key: "agency_groups",
    title: "Agency Group Messages",
    description: "Send updates to designated agency groups.",
  },
  {
    key: "opponent_assignments",
    title: "Opponent Assignments",
    description: "Notify staff of approved matchups.",
  },
  {
    key: "schedule_changes",
    title: "Schedule Changes",
    description: "Notify staff when battle dates or times change.",
  },
  {
    key: "battle_cancellations",
    title: "Battle Cancellations",
    description: "Notify staff of cancelled battles.",
  },
  {
    key: "new_event_announcements",
    title: "New Event Announcements",
    description: "Announce newly opened events.",
  },
  {
    key: "published_schedule_announcements",
    title: "Published Battle Schedules",
    description: "Distribute newly released schedules.",
  },
  {
    key: "daily_battle_summary",
    title: "Daily Battle Summary",
    description: "Send a daily summary to each agency.",
  },
  {
    key: "pre_battle_reminders",
    title: "Pre-Battle Reminders",
    description: "Remind assigned staff before battles.",
  },
] as const;

type Configuration = Record<
  string,
  boolean | string | number
>;

const endpoint =
  "/api/admin/lark/battles/configuration";

export default function BattleConfiguration() {
  const [config, setConfig] =
    useState<Configuration | null>(null);

  const [unavailable, setUnavailable] =
    useState<string[]>([]);

  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(endpoint, {
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error);
      }

      setConfig(data.configuration);
      setUnavailable(data.unavailable ?? []);
      setEnabled(data.enabled);

    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to load settings."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  function update(
    key: string,
    value: boolean | string | number
  ) {
    setConfig(previous =>
      previous
        ? { ...previous, [key]: value }
        : previous
    );

    setNotice("");
    setError("");
  }

  async function save() {
    if (!config || saving) return;

    setSaving(true);
    setNotice("");
    setError("");

    try {
      const response = await fetch(endpoint, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(config),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error);
      }

      setConfig(data.configuration);
      setUnavailable(data.unavailable ?? []);
      setEnabled(data.enabled);
      setNotice("Battle settings saved successfully.");

    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to save settings."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-2xl border border-amber-500/20 bg-black/30 p-5 space-y-5">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-amber-400">
            Battle Scheduling Configuration
          </h2>

          <span className={
            enabled
              ? "text-xs text-green-400"
              : "text-xs text-zinc-400"
          }>
            {enabled ? "ENABLED" : "DISABLED"}
          </span>
        </div>

        <p className="mt-2 text-sm text-zinc-400">
          Manage automatic Bloodline Arena notifications
          for agents and agency groups.
        </p>
      </div>

      {loading && (
        <p className="text-sm text-zinc-400">
          Loading battle settings...
        </p>
      )}

      {!loading && !config && (
        <button
          onClick={() => void load()}
          className="rounded-lg border border-amber-500/30 px-4 py-2 text-sm text-amber-400"
        >
          Reload Settings
        </button>
      )}

      {config && (
        <>
          <div className="divide-y divide-white/10">
            {options.map(option => {
              const locked =
                unavailable.includes(option.key);

              const checked =
                config[option.key] === true;

              return (
                <div
                  key={option.key}
                  className="flex items-center justify-between gap-4 py-4"
                >
                  <div>
                    <div className="font-semibold text-white">
                      {option.title}

                      {locked && (
                        <span className="ml-2 text-xs text-zinc-500">
                          Coming soon
                        </span>
                      )}
                    </div>

                    <p className="text-sm text-zinc-400">
                      {option.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-label={option.title}
                    aria-checked={checked}
                    disabled={locked || saving || loading}
                    onClick={() =>
                      update(option.key, !checked)
                    }
                    className={`relative h-6 w-11 shrink-0 rounded-full transition ${
                      checked
                        ? "bg-green-600"
                        : "bg-zinc-700"
                    } disabled:opacity-40`}
                  >
                    <span
                      className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${
                        checked ? "left-6" : "left-1"
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-2">
              <span className="block text-sm text-zinc-300">
                Daily summary time (CT)
              </span>

              <input
                type="time"
                value={String(config.daily_summary_time)}
                disabled={
                  saving ||
                  loading ||
                  unavailable.includes("daily_battle_summary")
                }
                onChange={event =>
                  update("daily_summary_time", event.target.value)
                }
                className="w-full rounded-lg border border-white/10 bg-zinc-900 p-3 text-white disabled:opacity-40"
              />
            </label>

            <label className="space-y-2">
              <span className="block text-sm text-zinc-300">
                Pre-battle reminder
              </span>

              <select
                value={Number(config.reminder_minutes)}
                disabled={
                  saving ||
                  loading ||
                  unavailable.includes("pre_battle_reminders")
                }
                onChange={event =>
                  update("reminder_minutes", Number(event.target.value))
                }
                className="w-full rounded-lg border border-white/10 bg-zinc-900 p-3 text-white disabled:opacity-40"
              >
                <option value={15}>15 minutes before</option>
                <option value={30}>30 minutes before</option>
                <option value={60}>1 hour before</option>
                <option value={120}>2 hours before</option>
              </select>
            </label>
          </div>

          <p className="text-xs text-zinc-500">
            Battle times are displayed in Eastern Time.
            Daily summary scheduling uses Central Time.
          </p>

          <button
            disabled={saving || loading}
            onClick={() => void save()}
            className="rounded-lg bg-amber-500 px-5 py-3 font-bold text-black disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Battle Settings"}
          </button>
        </>
      )}

      {notice && (
        <p role="status" className="text-sm text-green-400">
          {notice}
        </p>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}
    </section>
  );
}
