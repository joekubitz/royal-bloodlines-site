"use client";

import { useEffect, useState } from "react";

type Config = Record<string, boolean | string | number>;

const toggles = [
  ["agent_dms", "Private agent messages"],
  ["low_activity_alerts", "Creators behind pace"],
  ["close_to_completion_alerts", "Close to completion"],
  ["requirements_completed_alerts", "Requirements completed"],
  ["end_of_month_warnings", "End-of-month warnings"],
  ["skip_unchanged_imports", "Skip unchanged analytics imports"],
];

const numbers = [
  ["required_live_days", "Required LIVE days", 1, 31],
  ["required_live_hours", "Required LIVE hours", 1, 744],
  ["close_live_days", "Close to completion days", 1, 31],
  ["close_live_hours", "Close to completion hours", 1, 744],
  ["new_creator_grace_days", "New creator grace period (days)", 0, 30],
  ["alert_cooldown_hours", "Alert cooldown (hours)", 24, 168],
  ["max_data_age_days", "Maximum data age (days)", 1, 7],
  ["minimum_reporting_days", "Minimum reporting days", 1, 28],
  ["end_of_month_warning_days", "End-of-month warning (days)", 1, 14],
] as const;

export default function MonitoringConfiguration() {
  const [config, setConfig] = useState<Config>({});
  const [eligible, setEligible] = useState(0);
  const [connected, setConnected] = useState(0);
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  function applyData(data: {
    configuration: Config;
    eligibleAgents: number;
    connectedAgents: number;
  }) {
    setConfig(data.configuration);
    setEligible(data.eligibleAgents);
    setConnected(data.connectedAgents);
    setReady(true);
  }

  async function load() {
    setLoading(true);
    setNotice("");

    try {
      const response = await fetch(
        "/api/admin/lark/monitoring/configuration",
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

  function change(key: string, value: boolean | string | number) {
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
        "/api/admin/lark/monitoring/configuration",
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
      setNotice("Creator Monitoring settings saved.");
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
          Creator Monitoring Configuration
        </h2>
        <p className="mt-1 text-sm opacity-70">
          Automatically monitor monthly creator progress and
          send consolidated private alerts to connected agents.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-white/10 p-4">
          <p className="text-sm opacity-70">Eligible agents</p>
          <p className="text-2xl font-semibold">{eligible}</p>
        </div>
        <div className="rounded-xl border border-white/10 p-4">
          <p className="text-sm opacity-70">Connected agents</p>
          <p className="text-2xl font-semibold">{connected}</p>
        </div>
      </div>

      {connected === 0 && (
        <p className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-3 text-sm text-amber-400">
          Connect an eligible agent to Lark before activating monitoring.
        </p>
      )}

      {loading ? (
        <p className="text-sm opacity-70">Loading settings...</p>
      ) : ready ? (
        <>
          <label className="block text-sm">
            Daily delivery time (Central)
            <input
              type="time"
              value={String(config.delivery_time ?? "10:00")}
              onChange={event =>
                change("delivery_time", event.target.value)
              }
              className="mt-2 block rounded-lg border border-white/10 bg-black/20 p-3"
            />
          </label>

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

          <div className="rounded-xl border border-white/10 p-4 text-sm opacity-70">
            Inactivity and performance decline alerts are unavailable
            until reliable activity and comparable reporting data are available.
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {numbers.map(([key, label, min, max]) => (
              <label key={key} className="block text-sm">
                {label}
                <input
                  type="number"
                  min={min}
                  max={max}
                  step={1}
                  value={String(config[key] ?? "")}
                  onChange={event =>
                    change(key, Number(event.target.value))
                  }
                  className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 p-3"
                />
              </label>
            ))}
          </div>

          <p className="text-xs opacity-60">
            Monitoring uses imported Backstage statistics, not
            real-time TikTok activity. Previous-month and stale
            reporting data are automatically excluded.
          </p>

          <button
            type="button"
            disabled={saving}
            onClick={() => void save()}
            className="rounded-xl bg-amber-500 px-5 py-3 text-sm font-semibold text-black disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Monitoring Settings"}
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
