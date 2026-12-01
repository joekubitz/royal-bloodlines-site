"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";

type Account = {
  userId: string;
  role: string;
  email: string;
  name: string;
  linked: boolean;
  larkEmail: string | null;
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

export default function AccountLinking() {
  const router = useRouter();

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selected, setSelected] = useState("");
  const [email, setEmail] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const [result, setResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  async function loadAccounts() {
    setLoading(true);

    try {
      const response = await fetch(
        "/api/admin/lark/accounts",
        { cache: "no-store" }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "Unable to load accounts."
        );
      }

      setAccounts(data.accounts);
      setLoaded(true);
    } catch (error) {
      setLoaded(false);
      setResult({
        success: false,
        message: error instanceof Error
          ? error.message
          : "Unable to load accounts.",
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAccounts();
  }, []);

  async function linkAccount() {
    if (!selected || !email || saving) return;

    const account = accounts.find(
      item => item.userId === selected
    );

    if (!account || account.linked) return;

    if (!window.confirm(
      `Link ${account.name} (${account.email}) to the Lark account ${email}?`
    )) return;

    setSaving(true);
    setResult(null);

    try {
      const response = await fetch(
        "/api/admin/lark/accounts",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            userId: selected,
            email,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "Account linking failed."
        );
      }

      setResult({
        success: true,
        message: data.message,
      });

      setSelected("");
      setEmail("");

      await loadAccounts();
      router.refresh();

    } catch (error) {
      setResult({
        success: false,
        message: error instanceof Error
          ? error.message
          : "Account linking failed.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function toggleAccount(account: Account) {
    if (saving) return;

    const enabled = !account.enabled;

    const confirmed = window.confirm(
      enabled
        ? `Confirm you have independently verified that ${account.larkEmail} belongs to ${account.name}. Enable Lark delivery?`
        : `Disable Lark notifications for ${account.name}?`
    );

    if (!confirmed) return;

    setSaving(true);
    setResult(null);

    try {
      const response = await fetch(
        "/api/admin/lark/accounts",
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            userId: account.userId,
            enabled,
            verified: enabled,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "Account update failed."
        );
      }

      setResult({
        success: true,
        message: data.message,
      });

      await loadAccounts();
      router.refresh();

    } catch (error) {
      setResult({
        success: false,
        message: error instanceof Error
          ? error.message
          : "Account update failed.",
      });
    } finally {
      setSaving(false);
    }
  }

  const linkedCount = accounts.filter(
    account => account.linked
  ).length;

  const filteredAccounts = accounts.filter(account =>
    `${account.name} ${account.email} ${account.role} ${account.larkEmail ?? ""}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <div style={{
      borderTop: "1px solid rgba(201,151,50,0.15)",
      paddingTop: 20,
      marginTop: 20,
    }}>
      <h3 style={{ margin: "0 0 8px" }}>
        Agent & Staff Account Linking
      </h3>

      <p style={{ color: "#a3a3a3", fontSize: 12 }}>
        Connect Royals Bloodline staff accounts
        to their Lark identities.
      </p>

      <div style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 12,
        margin: "18px 0",
      }}>
        <span style={{ color: "#4ade80", fontSize: 12 }}>
          {loaded ? linkedCount : "—"} linked
        </span>

        <span style={{ color: "#fbbf24", fontSize: 12 }}>
          {loaded ? accounts.length - linkedCount : "—"} unlinked
        </span>

        <button
          type="button"
          disabled={loading || saving}
          onClick={() => {
            setResult(null);
            void loadAccounts();
          }}
          style={buttonStyle}
        >
          Refresh Accounts
        </button>
      </div>

      <form
        onSubmit={event => {
          event.preventDefault();
          void linkAccount();
        }}
        style={{ display: "grid", gap: 12 }}
      >
        <label>
          <span style={{ fontSize: 12, color: "#d9b15c" }}>
            Website Account
          </span>

          <select
            required
            value={selected}
            disabled={loading || saving || !loaded}
            style={inputStyle}
            onChange={event => {
              const id = event.target.value;
              setSelected(id);

              const account = accounts.find(
                item => item.userId === id
              );

              setEmail(account?.email ?? "");
            }}
          >
            <option value="">Select staff account...</option>

            {accounts.filter(account => !account.linked)
              .map(account => (
                <option
                  key={account.userId}
                  value={account.userId}
                >
                  {account.name} — {account.email}
                  {" "}({account.role})
                </option>
              ))}
          </select>
        </label>

        <label>
          <span style={{ fontSize: 12, color: "#d9b15c" }}>
            Lark Email Address
          </span>

          <input
            type="email"
            required
            maxLength={254}
            value={email}
            disabled={saving}
            onChange={event => setEmail(event.target.value)}
            placeholder="Enter their Lark email"
            style={inputStyle}
          />
        </label>

        <button
          type="submit"
          disabled={
            saving || loading || !loaded || !selected || !email
          }
          style={buttonStyle}
        >
          {saving ? "Linking Account..." : "Link Lark Account"}
        </button>
      </form>

      {result && (
        <p role="status" style={{
          fontSize: 12,
          color: result.success ? "#4ade80" : "#fca5a5",
          marginTop: 14,
        }}>
          {result.message}
        </p>
      )}

      <h3 style={{ marginTop: 30 }}>Staff Connections</h3>

      <input
        value={search}
        onChange={event => setSearch(event.target.value)}
        placeholder="Search staff accounts..."
        style={inputStyle}
      />

      <div style={{ marginTop: 12 }}>
        {loading ? (
          <p>Loading staff accounts...</p>
        ) : !loaded ? (
          <p>Staff accounts could not be loaded.</p>
        ) : filteredAccounts.length === 0 ? (
          <p>No matching accounts.</p>
        ) : (
          filteredAccounts.map(account => (
            <div key={account.userId} style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 12,
              padding: "15px 0",
              borderBottom: "1px solid rgba(201,151,50,0.10)",
            }}>
              <div style={{ overflowWrap: "anywhere" }}>
                <strong>{account.name}</strong>

                <div style={{ color: "#a3a3a3", fontSize: 11 }}>
                  {account.email} · {account.role}
                </div>

                {account.larkEmail && (
                  <div style={{ color: "#d9b15c", fontSize: 11 }}>
                    Lark: {account.larkEmail}
                  </div>
                )}
              </div>

              <span style={{
                color: account.enabled
                  ? "#4ade80"
                  : account.linked
                    ? "#fbbf24"
                    : "#a3a3a3",
                fontSize: 11,
                fontWeight: 800,
              }}>
                {account.enabled
                  ? "ACTIVE"
                  : account.linked
                    ? "LINKED / DISABLED"
                    : "NOT LINKED"}
              </span>

              {account.linked && (
                <button
                  type="button"
                  disabled={saving || loading}
                  onClick={() => void toggleAccount(account)}
                  style={{
                    ...buttonStyle,
                    color: account.enabled
                      ? "#fca5a5"
                      : "#4ade80",
                  }}
                >
                  {account.enabled
                    ? "Disable"
                    : "Verify & Enable"}
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
