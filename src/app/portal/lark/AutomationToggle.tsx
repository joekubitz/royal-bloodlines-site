"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function AutomationToggle({
  featureKey,
  title,
  enabled,
  available,
}: {
  featureKey: string;
  title: string;
  enabled: boolean;
  available: boolean;
}) {
  const router = useRouter();
  const [active, setActive] = useState(enabled);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");

  async function toggle() {
    if (saving || (!available && !active)) return;

    const next = !active;

    const confirmed = window.confirm(
      next
        ? `Enable ${title}? This allows this automation to queue messages for Lark delivery.`
        : `Disable ${title}? Unsent messages may be cancelled.`
    );

    if (!confirmed) return;

    setSaving(true);
    setFeedback("");

    try {
      const response = await fetch(
        "/api/admin/lark/settings",
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            feature_key: featureKey,
            enabled: next,
            confirmed: true,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Unable to update automation."
        );
      }

      setActive(result.setting.enabled);
      router.refresh();

    } catch (error) {
      setFeedback(
        error instanceof Error
          ? error.message
          : "Unable to update automation."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{
      display: "grid",
      justifyItems: "end",
      gap: 6,
      maxWidth: 180,
    }}>
      <button
        type="button"
        role="switch"
        aria-label={title}
        aria-checked={active}
        disabled={saving || (!available && !active)}
        onClick={toggle}
        style={{
          width: 44,
          height: 25,
          padding: 3,
          borderRadius: 20,
          border: "1px solid rgba(201,151,50,0.25)",
          background: active ? "#15803d" : "#353535",
          display: "flex",
          alignItems: "center",
          justifyContent: active
            ? "flex-end" : "flex-start",
          cursor: saving || (!available && !active)
            ? "not-allowed" : "pointer",
          opacity: available || active ? 1 : 0.45,
        }}
      >
        <span style={{
          width: 17,
          height: 17,
          borderRadius: "50%",
          background: "#ffffff",
        }} />
      </button>

      <span style={{
        color: active ? "#4ade80" : "#a1a1aa",
        fontSize: 10,
        fontWeight: 800,
      }}>
        {saving
          ? "SAVING..."
          : active
            ? "ENABLED"
            : !available
              ? "COMING SOON"
              : "DISABLED"}
      </span>

      {feedback && (
        <span role="alert" style={{
          color: "#fca5a5",
          fontSize: 10,
          textAlign: "right",
          lineHeight: 1.5,
        }}>
          {feedback}
        </span>
      )}
    </div>
  );
}
