"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";

type Group = {
  chat_id: string;
  chat_name: string;
  purpose: string;
  agency_id: string | null;
  enabled: boolean;
};

type DiscoveredGroup = {
  chatId: string;
  name: string;
};

type Agency = {
  id: string;
  name: string;
};

const purposes: Record<string, string> = {
  general: "General Communication",
  announcements: "Official Announcements",
  battle_schedules: "Battle Schedules",
  leadership: "Leadership Updates",
  agency: "Specific Agency",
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

export default function GroupManagement() {
  const router = useRouter();

  const [groups, setGroups] = useState<Group[]>([]);
  const [discovered, setDiscovered] =
    useState<DiscoveredGroup[]>([]);
  const [agencies, setAgencies] = useState<Agency[]>([]);

  const [selected, setSelected] = useState("");
  const [purpose, setPurpose] = useState("announcements");
  const [agencyId, setAgencyId] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const [result, setResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  async function loadGroups(discover = false) {
    setLoading(true);

    try {
      const response = await fetch(
        `/api/admin/lark/groups${discover ? "?discover=true" : ""}`,
        { cache: "no-store" }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Could not load groups.");
      }

      setGroups(data.linkedGroups);
      setAgencies(data.agencies);
      setLoaded(true);

      if (discover) {
        setDiscovered(data.discoveredGroups ?? []);

        setResult({
          success: !data.discoveryError,
          message: data.discoveryError ||
            `${data.discoveredGroups.length} Lark groups discovered.`,
        });
      }

    } catch (error) {
      setLoaded(false);

      setResult({
        success: false,
        message: error instanceof Error
          ? error.message
          : "Could not load groups.",
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadGroups();
  }, []);

  async function connectGroup() {
    if (saving || !selected) return;

    const group = discovered.find(
      item => item.chatId === selected
    );

    if (!group) return;

    if (!window.confirm(
      `Connect ${group.name} as ${purposes[purpose]}?`
    )) return;

    setSaving(true);
    setResult(null);

    try {
      const response = await fetch(
        "/api/admin/lark/groups",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            chatId: selected,
            purpose,
            agencyId: purpose === "agency" ? agencyId : null,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Group connection failed.");
      }

      setResult({
        success: true,
        message: data.message,
      });

      setSelected("");
      setAgencyId("");

      await loadGroups();
      router.refresh();

    } catch (error) {
      setResult({
        success: false,
        message: error instanceof Error
          ? error.message
          : "Group connection failed.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function toggleGroup(group: Group) {
    if (saving) return;

    const enabled = !group.enabled;

    if (!window.confirm(
      enabled
        ? `Confirm you have verified the membership and intended audience of ${group.chat_name}. Enable this group?`
        : `Disable automated delivery to ${group.chat_name}?`
    )) return;

    setSaving(true);
    setResult(null);

    try {
      const response = await fetch(
        "/api/admin/lark/groups",
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            chatId: group.chat_id,
            enabled,
            verified: enabled,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Group update failed.");
      }

      setResult({
        success: true,
        message: data.message,
      });

      await loadGroups();
      router.refresh();

    } catch (error) {
      setResult({
        success: false,
        message: error instanceof Error
          ? error.message
          : "Group update failed.",
      });
    } finally {
      setSaving(false);
    }
  }

  const availableGroups = discovered.filter(
    group => !groups.some(
      linked => linked.chat_id === group.chatId
    )
  );

  return (
    <div style={{
      borderTop: "1px solid rgba(201,151,50,0.15)",
      paddingTop: 22,
      marginTop: 24,
    }}>
      <h3 style={{ margin: "0 0 8px" }}>
        Lark Group Management
      </h3>

      <p style={{ color: "#a3a3a3", fontSize: 12 }}>
        Connect designated Lark groups for announcements,
        battle schedules and agency communication.
      </p>

      <button
        type="button"
        disabled={loading || saving}
        onClick={() => {
          setResult(null);
          void loadGroups(true);
        }}
        style={{ ...buttonStyle, margin: "14px 0" }}
      >
        {loading ? "Loading..." : "Discover Lark Groups"}
      </button>

      <form
        onSubmit={event => {
          event.preventDefault();
          void connectGroup();
        }}
        style={{ display: "grid", gap: 12 }}
      >
        <label>
          <span style={{ color: "#d9b15c", fontSize: 12 }}>
            Lark Group
          </span>

          <select
            required
            value={selected}
            disabled={loading || saving || !loaded}
            onChange={event => setSelected(event.target.value)}
            style={inputStyle}
          >
            <option value="">Select a discovered group...</option>

            {availableGroups.map(group => (
              <option key={group.chatId} value={group.chatId}>
                {group.name}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span style={{ color: "#d9b15c", fontSize: 12 }}>
            Group Purpose
          </span>

          <select
            value={purpose}
            disabled={saving}
            onChange={event => {
              setPurpose(event.target.value);
              setAgencyId("");
            }}
            style={inputStyle}
          >
            {Object.entries(purposes).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>

        {purpose === "agency" && (
          <label>
            <span style={{ color: "#d9b15c", fontSize: 12 }}>
              Assigned Agency
            </span>

            <select
              required
              value={agencyId}
              disabled={saving}
              onChange={event => setAgencyId(event.target.value)}
              style={inputStyle}
            >
              <option value="">Select agency...</option>

              {agencies.map(agency => (
                <option key={agency.id} value={agency.id}>
                  {agency.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <button
          type="submit"
          disabled={
            loading || saving || !loaded || !selected ||
            (purpose === "agency" && !agencyId)
          }
          style={buttonStyle}
        >
          {saving ? "Saving..." : "Connect Lark Group"}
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

      <h3 style={{ marginTop: 28 }}>Connected Groups</h3>

      {loading ? (
        <p>Loading groups...</p>
      ) : !loaded ? (
        <p>Group information unavailable.</p>
      ) : groups.length === 0 ? (
        <p style={{ color: "#a3a3a3", fontSize: 12 }}>
          No Lark groups connected yet.
        </p>
      ) : (
        groups.map(group => (
          <div key={group.chat_id} style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 12,
            padding: "16px 0",
            borderBottom: "1px solid rgba(201,151,50,0.10)",
          }}>
            <div>
              <strong>{group.chat_name}</strong>

              <div style={{
                color: "#a3a3a3",
                fontSize: 12,
                marginTop: 4,
              }}>
                {purposes[group.purpose] ?? group.purpose}
              </div>

              {group.agency_id && (
                <div style={{ color: "#d9b15c", fontSize: 11 }}>
                  {agencies.find(
                    agency => agency.id === group.agency_id
                  )?.name ?? "Assigned agency"}
                </div>
              )}
            </div>

            <span style={{
              color: group.enabled ? "#4ade80" : "#fbbf24",
              fontSize: 11,
              fontWeight: 800,
            }}>
              {group.enabled ? "ACTIVE" : "DISABLED"}
            </span>

            <button
              type="button"
              disabled={saving || loading}
              onClick={() => void toggleGroup(group)}
              style={{
                ...buttonStyle,
                color: group.enabled ? "#fca5a5" : "#4ade80",
              }}
            >
              {group.enabled ? "Disable" : "Verify & Enable"}
            </button>
          </div>
        ))
      )}
    </div>
  );
}
