"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Account = {
  userId: string;
  name: string;
  email: string;
  larkEmail: string | null;
  enabled: boolean;
};

type Group = {
  chat_id: string;
  chat_name: string;
  enabled: boolean;
};

const inputStyle = {
  width: "100%",
  padding: "12px 14px",
  borderRadius: 12,
  border: "1px solid rgba(201,151,50,0.20)",
  background: "#121010",
  color: "#f7f1e8",
  fontSize: 13,
};

const buttonStyle = {
  padding: "12px 18px",
  borderRadius: 12,
  border: "1px solid rgba(201,151,50,0.30)",
  background: "rgba(201,151,50,0.10)",
  color: "#d9b15c",
  fontWeight: 800,
  fontSize: 12,
};

export default function TestMessaging() {
  const router = useRouter();

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);

  const [recipientType, setRecipientType] =
    useState<"open_id" | "chat_id">("open_id");

  const [targetId, setTargetId] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const [result, setResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  async function loadRecipients() {
    setLoading(true);
    setResult(null);
    setTargetId("");
    setLoaded(false);

    try {
      const [accountResponse, groupResponse] =
        await Promise.all([
          fetch("/api/admin/lark/accounts", {
            cache: "no-store",
          }),
          fetch("/api/admin/lark/groups", {
            cache: "no-store",
          }),
        ]);

      const accountData = await accountResponse.json();
      const groupData = await groupResponse.json();

      if (
        !accountResponse.ok ||
        !groupResponse.ok ||
        !accountData.success ||
        !groupData.success
      ) {
        throw new Error("Could not load test recipients.");
      }

      setAccounts(
        accountData.accounts.filter(
          (account: Account) => account.enabled
        )
      );

      setGroups(
        groupData.linkedGroups.filter(
          (group: Group) => group.enabled
        )
      );

      setLoaded(true);

    } catch (error) {
      setResult({
        success: false,
        message: error instanceof Error
          ? error.message
          : "Could not load recipients.",
      });
    } finally {
      setLoading(false);
    }
  }

  async function sendTest() {
    if (!targetId || sending || !loaded) return;

    const name = recipientType === "open_id"
      ? accounts.find(
          account => account.userId === targetId
        )?.name
      : groups.find(
          group => group.chat_id === targetId
        )?.chat_name;

    if (!name) return;

    if (!window.confirm(
      `Send a test Lark message to ${name}?`
    )) return;

    setSending(true);
    setResult(null);

    try {
      const response = await fetch(
        "/api/admin/lark/test-message",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            recipientType,
            targetId,
          }),
        }
      );

      const data = await response.json();

      setResult({
        success: response.ok && data.success === true,
        message:
          data.message ||
          data.error ||
          "Test message failed.",
      });

      router.refresh();

    } catch {
      setResult({
        success: false,
        message:
          "Delivery could not be confirmed. Check Lark before retrying.",
      });
    } finally {
      setSending(false);
    }
  }

  return (
    <div style={{
      borderTop: "1px solid rgba(201,151,50,0.15)",
      marginTop: 24,
      paddingTop: 22,
    }}>
      <h3 style={{ margin: "0 0 8px" }}>
        Test Lark Messaging
      </h3>

      <p style={{ color: "#a3a3a3", fontSize: 12 }}>
        Send a test notification to a verified,
        enabled staff account or group.
      </p>

      <button
        type="button"
        disabled={loading || sending}
        onClick={() => void loadRecipients()}
        style={{ ...buttonStyle, margin: "14px 0" }}
      >
        {loading ? "Loading..." : "Load Test Recipients"}
      </button>

      <form
        onSubmit={event => {
          event.preventDefault();
          void sendTest();
        }}
        style={{ display: "grid", gap: 12 }}
      >
        <label>
          <span style={{ color: "#d9b15c", fontSize: 12 }}>
            Recipient Type
          </span>

          <select
            value={recipientType}
            disabled={sending || loading}
            onChange={event => {
              setRecipientType(
                event.target.value as "open_id" | "chat_id"
              );
              setTargetId("");
            }}
            style={inputStyle}
          >
            <option value="open_id">
              Private Direct Message
            </option>
            <option value="chat_id">
              Group Chat Message
            </option>
          </select>
        </label>

        <label>
          <span style={{ color: "#d9b15c", fontSize: 12 }}>
            Test Recipient
          </span>

          <select
            required
            disabled={!loaded || loading || sending}
            value={targetId}
            onChange={event => setTargetId(event.target.value)}
            style={inputStyle}
          >
            <option value="">Select recipient...</option>

            {recipientType === "open_id"
              ? accounts.map(account => (
                  <option
                    key={account.userId}
                    value={account.userId}
                  >
                    {account.name} — {account.larkEmail}
                  </option>
                ))
              : groups.map(group => (
                  <option
                    key={group.chat_id}
                    value={group.chat_id}
                  >
                    {group.chat_name}
                  </option>
                ))}
          </select>
        </label>

        <div style={{
          padding: 18,
          borderRadius: 14,
          border: "1px solid rgba(201,151,50,0.12)",
          background: "rgba(201,151,50,0.03)",
        }}>
          <strong style={{ color: "#d9b15c", fontSize: 13 }}>
            Message Preview
          </strong>

          <p style={{ fontSize: 13, fontWeight: 800 }}>
            Royals Bloodline Integration Test
          </p>

          <p style={{
            color: "#a3a3a3",
            fontSize: 12,
            lineHeight: 1.7,
          }}>
            The Royals Bloodline Assistant is connected!
            <br /><br />
            This is a test notification from the website.
            <br />
            No action is required.
          </p>
        </div>

        <button
          type="submit"
          disabled={!loaded || !targetId || loading || sending}
          style={{
            ...buttonStyle,
            opacity: !loaded || !targetId || loading || sending
              ? 0.5 : 1,
          }}
        >
          {sending ? "Sending Test..." : "Send Test Message"}
        </button>
      </form>

      {result && (
        <p role="status" style={{
          color: result.success ? "#4ade80" : "#fca5a5",
          fontSize: 12,
          marginTop: 14,
        }}>
          {result.message}
        </p>
      )}
    </div>
  );
}
