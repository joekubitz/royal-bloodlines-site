"use client";

import { useState } from "react";

type Props = {
  eventId: string;
  eventName: string;
  eventDate: string;
  eventTime: string;
};

export default function ShareEvent({
  eventId,
  eventName,
  eventDate,
  eventTime,
}: Props) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [feedback, setFeedback] = useState("");

  function toggle() {
    setUrl(
      `${window.location.origin}/bloodline-arena/events?event=${encodeURIComponent(eventId)}`
    );
    setFeedback("");
    setOpen(value => !value);
  }

  async function copy(kind: "link" | "discord" | "lark") {
    const message =
      kind === "discord"
        ? `👑 **${eventName}**\n\n📅 ${eventDate}\n⏰ ${eventTime} ET\n\nRegister through Bloodline Arena:\n${url}\n\nSign in to your Royals Bloodline account to participate.`
        : kind === "lark"
          ? `👑 ${eventName}\n\nDate: ${eventDate}\nTime: ${eventTime} ET\n\nRegister through Bloodline Arena:\n${url}\n\nSign in to your Royals Bloodline account to participate.`
          : url;

    try {
      await navigator.clipboard.writeText(message);
      setFeedback(
        kind === "link" ? "Signup link copied!" : "Announcement copied!"
      );
    } catch {
      setFeedback("Unable to copy automatically. Select and copy the link manually.");
    }
  }

  const buttonStyle = {
    padding: "10px 14px",
    borderRadius: 9,
    border: "1px solid #51432b",
    background: "#1d1a14",
    color: "#d4a853",
    fontWeight: 700,
    fontSize: 12,
    cursor: "pointer",
  };

  return (
    <>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        style={buttonStyle}
      >
        {open ? "Close Sharing" : "Share Event"}
      </button>

      {open && (
        <section
          style={{
            flex: "1 1 100%",
            minWidth: 0,
            padding: 18,
            border: "1px solid #393125",
            borderRadius: 12,
            background: "#151518",
            color: "#f4f4f5",
          }}
        >
          <h3 style={{ margin: 0, fontSize: 16 }}>
            Share Event Signup
          </h3>

          <p style={{
            color: "#a1a1aa",
            fontSize: 12,
            lineHeight: 1.6,
            margin: "8px 0 14px",
          }}>
            Share this event directly with creators on Discord,
            Lark or other platforms.
          </p>

          <input
            aria-label="Event signup link"
            value={url}
            readOnly
            onFocus={event => event.target.select()}
            style={{
              width: "100%",
              boxSizing: "border-box",
              padding: 12,
              borderRadius: 8,
              border: "1px solid #39393f",
              background: "#09090b",
              color: "#f4f4f5",
              fontSize: 12,
            }}
          />

          <div style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 8,
            marginTop: 12,
          }}>
            <button
              type="button"
              onClick={() => copy("link")}
              style={{
                ...buttonStyle,
                background: "#d4a853",
                color: "#09090b",
              }}
            >
              Copy Signup Link
            </button>

            <button
              type="button"
              onClick={() => copy("discord")}
              style={buttonStyle}
            >
              Copy Discord Announcement
            </button>

            <button
              type="button"
              onClick={() => copy("lark")}
              style={buttonStyle}
            >
              Copy Lark Announcement
            </button>
          </div>

          <p role="status" style={{
            color: "#d4a853",
            fontSize: 12,
            margin: "10px 0 0",
          }}>
            {feedback}
          </p>
        </section>
      )}
    </>
  );
}
