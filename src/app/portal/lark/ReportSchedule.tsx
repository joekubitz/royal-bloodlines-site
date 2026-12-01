"use client";

import { useState, useEffect } from "react";

type Configuration = {
  frequency: "daily" | "weekly" | "monthly";
  delivery_day: number;
  delivery_time: string;
  timezone: string;
  include_diamonds: boolean;
  include_compliance: boolean;
  include_battles: boolean;
  include_goals: boolean;
  include_previous_month: boolean;
  include_dashboard_link: boolean;
  skip_unchanged_imports: boolean;
};

const options = [
  ["include_diamonds", "Diamond Performance"],
  ["include_compliance", "Creator Compliance"],
  ["include_battles", "Battle Performance"],
  ["include_goals", "Monthly Diamond Goals"],
  ["include_previous_month", "Previous Month Performance"],
  ["include_dashboard_link", "Analytics Dashboard Link"],
  ["skip_unchanged_imports", "Skip Unchanged Backstage Imports"],
] as const;

const days = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const inputStyle = {
  width: "100%",
  padding: 12,
  background: "#151212",
  border: "1px solid #544126",
  borderRadius: 10,
  color: "#f7f1e8",
  colorScheme: "dark" as const,
};

export default function ReportSchedule() {
  const [config, setConfig] =
    useState<Configuration | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const response = await fetch(
          "/api/admin/lark/reports/configuration",
          { cache: "no-store" }
        );

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(
            result.error || "Unable to load settings."
          );
        }

        setConfig(result.settings.configuration);

      } catch (error) {
        setFailed(true);
        setFeedback(
          error instanceof Error
            ? error.message
            : "Unable to load settings."
        );
      } finally {
        setLoading(false);
      }
    }

    load();
  }, []);

  function update<K extends keyof Configuration>(
    key: K,
    value: Configuration[K]
  ) {
    setConfig(previous =>
      previous
        ? { ...previous, [key]: value }
        : previous
    );

    setFeedback("");
  }

  async function save() {
    if (!config || saving) return;

    setSaving(true);
    setFailed(false);
    setFeedback("");

    try {
      const response = await fetch(
        "/api/admin/lark/reports/configuration",
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(config),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Unable to save settings."
        );
      }

      setConfig(result.settings.configuration);
      setFeedback("Report configuration saved.");

    } catch (error) {
      setFailed(true);
      setFeedback(
        error instanceof Error
          ? error.message
          : "Unable to save settings."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section style={{
      marginTop: 22,
      padding: 20,
      border: "1px solid rgba(201,151,50,0.20)",
      borderRadius: 18,
      background: "rgba(201,151,50,0.03)",
      display: "grid",
      gap: 16,
    }}>
      <div>
        <h3 style={{ margin: 0 }}>
          Automatic Report Scheduling
        </h3>

        <p style={{
          color: "#a1a1aa",
          fontSize: 12,
          lineHeight: 1.6,
        }}>
          Configure when personalized agent reports
          will be delivered through Lark.
        </p>
      </div>

      {loading && (
        <p>Loading report configuration...</p>
      )}

      {config && (
        <fieldset
          disabled={saving}
          style={{
            border: 0,
            margin: 0,
            padding: 0,
            minWidth: 0,
            display: "grid",
            gap: 16,
          }}
        >
          <label>
            <p style={{ fontSize: 12 }}>
              Report Frequency
            </p>

            <select
              value={config.frequency}
              onChange={event => update(
                "frequency",
                event.target.value as Configuration["frequency"]
              )}
              style={inputStyle}
            >
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </label>

          {config.frequency === "weekly" && (
            <label>
              <p style={{ fontSize: 12 }}>
                Delivery Day
              </p>

              <select
                value={config.delivery_day}
                onChange={event => update(
                  "delivery_day",
                  Number(event.target.value)
                )}
                style={inputStyle}
              >
                {days.map((day, index) => (
                  <option key={day} value={index}>
                    {day}
                  </option>
                ))}
              </select>
            </label>
          )}

          {config.frequency === "monthly" && (
            <p style={{
              color: "#a1a1aa",
              fontSize: 12,
            }}>
              Reports are scheduled for the first
              day of each month.
            </p>
          )}

          <label>
            <p style={{ fontSize: 12 }}>
              Delivery Time — Central Time
            </p>

            <input
              type="time"
              value={config.delivery_time}
              onChange={event => update(
                "delivery_time",
                event.target.value
              )}
              style={inputStyle}
            />
          </label>

          <div style={{
            padding: 16,
            background: "#151212",
            borderRadius: 12,
            display: "grid",
            gap: 14,
          }}>
            <strong style={{
              color: "#d9b15c",
              fontSize: 12,
            }}>
              REPORT CONTENT & DELIVERY
            </strong>

            {options.map(([key, label]) => (
              <label
                key={key}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  fontSize: 13,
                }}
              >
                <input
                  type="checkbox"
                  checked={config[key]}
                  onChange={event => update(
                    key,
                    event.target.checked
                  )}
                  style={{ accentColor: "#c99732" }}
                />
                {label}
              </label>
            ))}
          </div>

          <div style={{
            padding: 14,
            background: "#211a13",
            borderRadius: 12,
            color: "#d9b15c",
            fontSize: 12,
            lineHeight: 1.7,
          }}>
            Reports are delivered privately to
            authorized agents with enabled Lark
            connections. Scheduling uses Central Time
            and observes daylight saving time.
          </div>

          <button
            type="button"
            onClick={save}
            disabled={saving}
            style={{
              background: "#2c2113",
              border: "1px solid #80602b",
              borderRadius: 10,
              padding: 14,
              color: "#d9b15c",
              fontWeight: 800,
              cursor: saving ? "wait" : "pointer",
            }}
          >
            {saving
              ? "SAVING..."
              : "SAVE REPORT CONFIGURATION"}
          </button>
        </fieldset>
      )}

      {feedback && (
        <p role="status" style={{
          fontSize: 12,
          color: failed ? "#fca5a5" : "#4ade80",
        }}>
          {feedback}
        </p>
      )}

      <p style={{
        color: "#a1a1aa",
        fontSize: 11,
      }}>
        Saving configuration does not activate
        automatic report delivery.
      </p>
    </section>
  );
}
