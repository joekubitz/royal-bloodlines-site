"use client";

import { useEffect, useState } from "react";

type Config = Record<string, boolean | string | number>;

type ConfigurationResponse = {
  configuration: Config;
  registeredCreators: number;
  connectedAgents: number;
  pendingEvents: number;
};

const toggles = [
  ["agent_dms", "Private agent messages"],
  ["new_creator_notifications", "New creator notifications"],
  ["manager_transfer_notifications", "Manager transfer notifications"],
  ["website_registration_status", "Website profile status"],
  ["include_creator_statistics", "Include creator statistics"],
  ["include_onboarding_reminder", "Include onboarding reminder"],
];

export default function NewCreatorConfiguration() {
  const [config, setConfig] = useState<Config>({});
  const [stats, setStats] =
    useState<ConfigurationResponse | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  function applyData(data: ConfigurationResponse) {
    setConfig(data.configuration);
    setStats(data);
  }

  async function load() {
    setLoading(true);
    setNotice("");

    try {
      const response = await fetch(
        "/api/admin/lark/new-creators/configuration",
        { cache: "no-store" }
      );

      const data = await response.json();

      if (!response.ok) throw new Error(data.error);

      applyData(data);
    } catch (error) {
      setNotice(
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

  function change(
    key: string,
    value: boolean | string | number
  ) {
    setConfig(previous => ({
      ...previous,
      [key]: value,
    }));
  }

  async function save() {
    setSaving(true);
    setNotice("");

    try {
      const response = await fetch(
        "/api/admin/lark/new-creators/configuration",
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(config),
        }
      );

      const data = await response.json();

      if (!response.ok) throw new Error(data.error);

      applyData(data);
      setNotice("New Creator Alert settings saved.");
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Unable to save settings."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-2xl border border-white/10 bg-white/5 p-6 space-y-5">
      <div>
        <h2 className="text-xl font-semibold">
          New Creator Alerts Configuration
        </h2>
        <p className="mt-1 text-sm opacity-70">
          Automatically detect newly recruited creators
          from Backstage imports and notify assigned agents.
        </p>
      </div>

      {loading ? (
        <p className="text-sm opacity-70">
          Loading settings...
        </p>
      ) : stats ? (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              ["Tracked creators", stats.registeredCreators],
              ["Connected agents", stats.connectedAgents],
              ["Pending events", stats.pendingEvents],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-xl border border-white/10 p-4"
              >
                <p className="text-sm opacity-70">{label}</p>
                <p className="text-2xl font-semibold">
                  {Number(value).toLocaleString()}
                </p>
              </div>
            ))}
          </div>

          {stats.connectedAgents === 0 && (
            <p className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-3 text-sm text-amber-400">
              Connect an eligible agent before activating
              New Creator Alerts.
            </p>
          )}

          <div className="grid gap-3 md:grid-cols-2">
            {toggles.map(([key, label]) => (
              <label
                key={key}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/10 p-4 text-sm"
              >
                {label}
                <input
                  type="checkbox"
                  checked={config[key] === true}
                  onChange={event =>
                    change(key, event.target.checked)
                  }
                  className="h-5 w-5 accent-amber-500"
                />
              </label>
            ))}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="block text-sm">
              Maximum creator joining age (days)
              <input
                type="number"
                min={1}
                max={30}
                value={String(config.maximum_joining_days ?? 14)}
                onChange={event =>
                  change(
                    "maximum_joining_days",
                    Number(event.target.value)
                  )
                }
                className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 p-3"
              />
            </label>

            <label className="block text-sm">
              Maximum reporting data age (days)
              <input
                type="number"
                min={1}
                max={14}
                value={String(config.max_data_age_days ?? 7)}
                onChange={event =>
                  change(
                    "max_data_age_days",
                    Number(event.target.value)
                  )
                }
                className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 p-3"
              />
            </label>
          </div>

          <div className="rounded-xl border border-white/10 p-4 text-sm opacity-70">
            Historical creators are excluded from new creator
            notifications. Username changes do not create new
            creator events. Website profile matching is based
            on TikTok usernames.
          </div>

          <p className="text-xs opacity-60">
            Leadership and returning creator notifications
            are not available yet.
          </p>

          <button
            type="button"
            disabled={saving}
            onClick={() => void save()}
            className="rounded-xl bg-amber-500 px-5 py-3 text-sm font-semibold text-black disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Creator Alert Settings"}
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={() => void load()}
          className="rounded-lg border border-white/10 px-4 py-2"
        >
          Retry
        </button>
      )}

      {notice && (
        <p role="status" className="text-sm">{notice}</p>
      )}
    </section>
  );
}
