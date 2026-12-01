"use client";

import { useState, useRef } from "react";

type Agent = {
  user_id: string;
  manager: string;
  lark_linked: boolean;
  lark_enabled: boolean;
};

type Report = {
  title: string;
  message: string;
  reportingPeriod: string;
  importedAt: string | null;
  manager: string;
  totals: {
    creators: number;
    diamonds: number;
    requirementsMet: number;
    closeToCompletion: number;
    needsAttention: number;
  };
  complianceRate: number;
  diamondGoal: number | null;
  goalProgress: number | null;
};

const buttonStyle = {
  background: "#2c2113",
  border: "1px solid #80602b",
  borderRadius: 10,
  padding: "11px 16px",
  color: "#d9b15c",
  fontWeight: 800,
  cursor: "pointer",
};

export default function ReportConfiguration() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [selected, setSelected] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [feedback, setFeedback] = useState("");

  const [sending, setSending] = useState(false);
  const [deliveryFeedback, setDeliveryFeedback] =
    useState("");

  const requestIdRef = useRef<string | null>(null);
  const sendingRef = useRef(false);

  const agent = agents.find(
    item => item.user_id === selected
  );

  async function loadAgents() {
    setLoading(true);
    setFeedback("");
    setReport(null);
    setSelected("");

    try {
      const response = await fetch(
        "/api/admin/lark/reports",
        { cache: "no-store" }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Unable to load agents."
        );
      }

      setAgents(result.agents ?? []);
      setLoaded(true);

    } catch (error) {
      setAgents([]);
      setLoaded(false);
      setFeedback(
        error instanceof Error
          ? error.message
          : "Unable to load agents."
      );
    } finally {
      setLoading(false);
    }
  }

  async function previewReport() {
    if (!selected || loading) return;

    setLoading(true);
    setFeedback("");
    setReport(null);

    try {
      const response = await fetch(
        "/api/admin/lark/reports",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action: "preview",
            user_id: selected,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Unable to generate report."
        );
      }

      setReport(result.report);
      requestIdRef.current = null;
      setDeliveryFeedback("");

    } catch (error) {
      setFeedback(
        error instanceof Error
          ? error.message
          : "Unable to generate report."
      );
    } finally {
      setLoading(false);
    }
  }

  async function sendReport() {
    if (
      !selected ||
      !report ||
      !agent?.lark_enabled ||
      loading ||
      sendingRef.current
    ) return;

    if (!window.confirm(
      `Generate and queue the latest private performance report for ${agent.manager}?`
    )) return;

    sendingRef.current = true;
    setSending(true);
    setDeliveryFeedback("");

    if (!requestIdRef.current) {
      requestIdRef.current = crypto.randomUUID();
    }

    try {
      const response = await fetch(
        "/api/admin/lark/reports",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action: "send",
            user_id: selected,
            confirmed: true,
            request_id: requestIdRef.current,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Unable to queue report."
        );
      }

      setDeliveryFeedback(
        result.queued
          ? "Report queued successfully for Lark delivery."
          : result.reason || "Report was not queued."
      );

    } catch (error) {
      setDeliveryFeedback(
        error instanceof Error
          ? error.message
          : "Unable to queue report."
      );
    } finally {
      sendingRef.current = false;
      setSending(false);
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
          Agent Performance Reports
        </h3>

        <p style={{
          color: "#a1a1aa",
          fontSize: 12,
          lineHeight: 1.6,
        }}>
          Preview personalized reports using the latest
          available TikTok Backstage import.
        </p>
      </div>

      <button
        type="button"
        disabled={loading || sending}
        onClick={loadAgents}
        style={buttonStyle}
      >
        {loading ? "LOADING..." : "LOAD ELIGIBLE AGENTS"}
      </button>

      {loaded && (
        <div style={{
          display: "grid",
          gridTemplateColumns:
            "repeat(auto-fit,minmax(120px,1fr))",
          gap: 10,
        }}>
          {[
            ["Eligible Agents", agents.length],
            [
              "Lark Ready",
              agents.filter(a => a.lark_enabled).length,
            ],
            [
              "Not Ready",
              agents.filter(a => !a.lark_enabled).length,
            ],
          ].map(([label, value]) => (
            <div key={label} style={{
              background: "#151212",
              borderRadius: 12,
              padding: 14,
            }}>
              <div style={{
                color: "#a1a1aa",
                fontSize: 11,
              }}>
                {label}
              </div>
              <strong style={{
                color: "#d9b15c",
                fontSize: 26,
              }}>
                {value}
              </strong>
            </div>
          ))}
        </div>
      )}

      {loaded && (
        <select
          disabled={loading || sending}
          value={selected}
          onChange={event => {
            setSelected(event.target.value);
            setReport(null);
            setFeedback("");
          }}
          style={{
            background: "#151212",
            color: "#f7f1e8",
            border: "1px solid #544126",
            borderRadius: 10,
            padding: 12,
            width: "100%",
          }}
        >
          <option value="">Select an agent</option>

          {agents.map(item => (
            <option
              key={item.user_id}
              value={item.user_id}
            >
              {item.manager} — {
                item.lark_enabled
                  ? "Lark Ready"
                  : item.lark_linked
                    ? "Lark Disabled"
                    : "Not Linked"
              }
            </option>
          ))}
        </select>
      )}

      {agent && (
        <>
          <div style={{
            color: agent.lark_enabled
              ? "#4ade80"
              : "#fbbf24",
            fontSize: 12,
          }}>
            {agent.lark_enabled
              ? "Agent has an enabled Lark connection."
              : "Agent is not ready for Lark delivery."}
          </div>

          <button
            type="button"
            disabled={loading || sending}
            onClick={previewReport}
            style={buttonStyle}
          >
            {loading
              ? "GENERATING..."
              : "GENERATE REPORT PREVIEW"}
          </button>
        </>
      )}

      {report && (
        <div style={{
          background: "#151212",
          borderRadius: 16,
          border: "1px solid #544126",
          padding: 20,
          display: "grid",
          gap: 16,
        }}>
          <div style={{
            color: "#d9b15c",
            fontSize: 10,
            fontWeight: 900,
            letterSpacing: 2,
          }}>
            PRIVATE REPORT PREVIEW
          </div>

          <div style={{
            display: "grid",
            gridTemplateColumns:
              "repeat(auto-fit,minmax(135px,1fr))",
            gap: 12,
          }}>
            {[
              ["Diamonds", report.totals.diamonds],
              ["Creators", report.totals.creators],
              [
                "Requirements Met",
                report.totals.requirementsMet,
              ],
              [
                "Close to Completion",
                report.totals.closeToCompletion,
              ],
              [
                "Needs Attention",
                report.totals.needsAttention,
              ],
              [
                "Compliance",
                `${report.complianceRate}%`,
              ],
            ].map(([label, value]) => (
              <div key={label} style={{
                background: "#211a13",
                padding: 14,
                borderRadius: 12,
              }}>
                <div style={{
                  fontSize: 11,
                  color: "#a1a1aa",
                }}>
                  {label}
                </div>

                <strong style={{
                  fontSize: 23,
                  color: "#d9b15c",
                }}>
                  {typeof value === "number"
                    ? value.toLocaleString("en-US")
                    : value}
                </strong>
              </div>
            ))}
          </div>

          <strong>{report.title}</strong>

          <div style={{
            whiteSpace: "pre-wrap",
            overflowWrap: "anywhere",
            fontSize: 13,
            lineHeight: 1.8,
            color: "#e5ded5",
          }}>
            {report.message}
          </div>

          <div style={{
            fontSize: 11,
            color: "#fbbf24",
          }}>
            Preview of the selected agent's report.
            Sending regenerates it using the latest available data.
          </div>

          <button
            type="button"
            disabled={
              sending ||
              loading ||
              !agent?.lark_enabled
            }
            onClick={sendReport}
            style={{
              ...buttonStyle,
              opacity: agent?.lark_enabled ? 1 : 0.45,
            }}
          >
            {sending
              ? "QUEUEING REPORT..."
              : "SEND REPORT VIA LARK"}
          </button>

          {deliveryFeedback && (
            <p role="status" style={{
              color: "#d9b15c",
              fontSize: 12,
            }}>
              {deliveryFeedback}
            </p>
          )}
        </div>
      )}

      {feedback && (
        <p role="alert" style={{
          color: "#fca5a5",
          fontSize: 12,
        }}>
          {feedback}
        </p>
      )}
    </section>
  );
}
