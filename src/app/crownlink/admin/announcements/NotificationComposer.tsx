"use client";

import { useState, useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  createAnnouncement,
  previewRecipients,
} from "./actions";

export default function NotificationComposer({
  children,
}: {
  children: ReactNode;
}) {
  const router = useRouter();
  const sendingRef = useRef(false);
  const requestIdRef = useRef<string | null>(null);

  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [recipientCount, setRecipientCount] =
    useState<number | null>(null);

  const [larkCount, setLarkCount] =
    useState<number | null>(null);

  const [larkError, setLarkError] =
    useState<string | null>(null);

  const formRef = useRef<HTMLFormElement>(null);

  async function checkRecipients() {
    if (!formRef.current || checking) return;

    setChecking(true);

    try {
      const result = await previewRecipients(
        new FormData(formRef.current)
      );
      setRecipientCount(result.count);
      setLarkCount(result.larkCount);
      setLarkError(result.larkError);
    } catch {
      setFeedback("Unable to calculate recipients.");
    } finally {
      setChecking(false);
    }
  }

  return (
    <form
      ref={formRef}
      className="rb-announcement-form"
      onChange={(event) => {
        const data = new FormData(event.currentTarget);

        requestIdRef.current = null;
        setTitle(String(data.get("title") || ""));
        setMessage(String(data.get("message") || ""));
        setRecipientCount(null);
        setLarkCount(null);
        setLarkError(null);
        setFeedback("");
      }}
      onSubmit={async (event) => {
        event.preventDefault();

        if (sendingRef.current) return;

        const form = event.currentTarget;
        const data = new FormData(form);

        if (!requestIdRef.current) {
          requestIdRef.current = crypto.randomUUID();
        }

        data.set("request_id", requestIdRef.current);

        if (
          !data.has("send_notification") &&
          !data.has("send_ios_push") &&
          !data.has("send_discord") &&
          !data.has("send_lark")
        ) {
          setFeedback("Choose at least one delivery method.");
          return;
        }

        sendingRef.current = true;
        setSending(true);
        setFeedback("");

        try {
          const preview = await previewRecipients(data);

          setRecipientCount(preview.count);
          setLarkCount(preview.larkCount);
          setLarkError(preview.larkError);

          if (data.has("send_lark") && preview.larkError) {
            setFeedback(preview.larkError);
            return;
          }

          if (!preview.count) {
            setFeedback("No eligible recipients found.");
            return;
          }

          if (!window.confirm(
            `Publish this announcement? Eligible accounts: ${preview.count}.` +
            (data.has("send_lark")
              ? ` Lark destinations: ${preview.larkCount}.`
              : "")
          )) return;

          const result = await createAnnouncement(data);

          setFeedback(
            `Announcement processed. Recipients: ${result.recipientCount}. ` +
            `Website: ${result.websiteNotificationCount}. ` +
            `iOS accepted: ${result.iosPushSentCount}. ` +
            `iOS failed: ${result.iosPushFailedCount}. ` +
            `Discord sent: ${result.discordSentCount}. ` +
            `Discord failed: ${result.discordFailedCount}. ` +
            `Lark queued: ${result.larkQueuedCount}.` +
            (result.larkQueueError
              ? ` Warning: ${result.larkQueueError}`
              : "")
          );

          requestIdRef.current = null;
          form.reset();
          setRecipientCount(null);
          setLarkCount(null);
          setLarkError(null);
          setTitle("");
          setMessage("");
          router.refresh();
        } catch {
          setFeedback(
            "Sending failed or was interrupted. Check history before retrying."
          );
        } finally {
          sendingRef.current = false;
          setSending(false);
        }
      }}
    >
      <fieldset
        disabled={sending}
        style={{
          border: 0,
          padding: 0,
          margin: 0,
          minWidth: 0,
          display: "grid",
          gap: 16,
        }}
      >

      <div className="rb-announcement-fields">
        {children}
      </div>

      <div className="rb-announcement-review-heading">
        <span>03</span>
        <div>
          <h3>Preview & delivery review</h3>
          <p>Review your message and verify recipients before publishing.</p>
        </div>
      </div>


        <div style={{
          padding: 20,
          background: "#151212",
          border: "1px solid #544126",
          borderRadius: 18,
        }}>
          <div style={{
            color: "#d9b15c",
            fontSize: 10,
            fontWeight: 900,
            letterSpacing: 2,
            marginBottom: 15,
          }}>
            LIVE NOTIFICATION PREVIEW
          </div>

          <div style={{
            background: "#292525",
            padding: 16,
            borderRadius: 16,
            overflowWrap: "anywhere",
          }}>
            <div style={{
              color: "#d9b15c",
              fontSize: 11,
              marginBottom: 10,
            }}>
              🔔 ROYALS BLOODLINE
            </div>

            <strong>
              {title || "Notification title"}
            </strong>

            <p style={{
              fontSize: 13,
              color: "#c8bfb6",
              whiteSpace: "pre-wrap",
              maxHeight: 180,
              overflowY: "auto",
            }}>
              {message || "Your notification message will appear here."}
            </p>
          </div>
        </div>

        <div style={{
          padding: 16,
          background: "#151212",
          borderRadius: 12,
          border: "1px solid #544126",
        }}>
          <button
            type="button"
            disabled={checking || sending}
            onClick={checkRecipients}
            style={{
              cursor: "pointer",
              background: "#2c2113",
              border: "1px solid #80602b",
              borderRadius: 10,
              padding: "10px 15px",
              color: "#d9b15c",
            }}
          >
            {checking ? "Calculating..." : "Check Recipient Count"}
          </button>

          {recipientCount !== null && (
            <p style={{ color: "#d9b15c" }}>
              {recipientCount} eligible website accounts
            </p>
          )}

          {larkCount !== null && (
            <p style={{ color: "#d9b15c", fontSize: 12 }}>
              {larkCount} eligible Lark destinations
            </p>
          )}

          {larkError && (
            <p style={{ color: "#fca5a5", fontSize: 12 }}>
              {larkError}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={sending}
          style={{
            background: "#723b10",
            color: "#ffbb62",
            border: "1px solid #b86a20",
            borderRadius: 12,
            padding: 16,
            fontWeight: 900,
            cursor: sending ? "wait" : "pointer",
          }}
        >
          {sending
            ? "SENDING NOTIFICATION..."
            : "REVIEW & SEND NOTIFICATION"}
        </button>
      </fieldset>

      {feedback && (
        <div role="status" style={{
          padding: 18,
          background: "#211a13",
          color: "#e8bc60",
          borderRadius: 12,
          lineHeight: 1.6,
        }}>
          {feedback}
        </div>
      )}
    </form>
  );
}
