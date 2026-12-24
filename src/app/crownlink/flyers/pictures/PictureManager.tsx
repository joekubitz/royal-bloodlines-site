"use client";


import "../../member-services.css";
import "../flyers-v2.css";
import { useEffect, useState } from "react";
import PictureUpload from "./PictureUpload";

type Creator = {
  userId: string;
  username: string | null;
  displayName: string | null;
  agency: string;
  hasPicture: boolean;
  updatedAt: string | null;
};

const endpoint = "/api/crownlink/flyers/pictures";

export default function PictureManager({ role }: { role: string }) {
  const [creators, setCreators] = useState<Creator[]>([]);
  const [search, setSearch] = useState("");
  const [agency, setAgency] = useState("");
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState("");
  const [page, setPage] = useState(1);

  async function load() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      const data = await response.json();

      if (!response.ok) throw new Error(data.error);
      setCreators(data.creators ?? []);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to load creators.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function viewPicture(creatorId: string) {
    setError("");

    try {
      const form = new FormData();
      form.append("creatorId", creatorId);
      form.append("action", "preview");

      const response = await fetch(endpoint, {
        method: "POST",
        body: form
      });

      const data = await response.json();

      if (!response.ok) throw new Error(data.error);
      setPreview(data.photo || "");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Preview failed.");
    }
  }

  const complete = creators.filter(c => c.hasPicture).length;
  const agencies = [...new Set(creators.map(c => c.agency))].sort();

  const filtered = creators.filter(c => {
    const text = `${c.username ?? ""} ${c.displayName ?? ""}`.toLowerCase();

    return text.includes(search.toLowerCase()) &&
      (!agency || c.agency === agency) &&
      (filter === "all" ||
        (filter === "ready" && c.hasPicture) ||
        (filter === "missing" && !c.hasPicture));
  }).sort((a, b) => (a.username ?? "").localeCompare(b.username ?? ""));


  const pageSize = 25;
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pages);
  const visible = filtered.slice(
    (current - 1) * pageSize,
    current * pageSize
  );

  const completion = creators.length
    ? Math.round(complete / creators.length * 100)
    : 0;

  const tabs = [
    { value: "all", label: "All creators", count: creators.length },
    { value: "ready", label: "Ready", count: complete },
    { value: "missing", label: "Missing", count: creators.length - complete },
  ];

  return (
    <main className="rb-service-workspace rb-picture-directory">
      <header className="rb-sw-header">
        <div>
          <p className="rb-sw-eyebrow">Flyer Management</p>
          <h1>Picture Manager</h1>
          <p>Manage creator pictures for official battle flyers.</p>
        </div>

        <div className="rb-sw-actions">
          <a
            href={role === "admin"
              ? "/bloodline-arena/admin/flyers"
              : "/bloodline-arena/agent"}
            className="rb-sw-secondary"
          >
            {role === "admin" ? "Flyer Studio" : "Dashboard"}
          </a>

          <button
            className="rb-sw-primary"
            onClick={() => void load()}
            disabled={loading}
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </header>

      <div className="rb-sw-stats">
        {tabs.map((tab) => (
          <button
            key={tab.value}
            className={filter === tab.value ? "selected" : ""}
            aria-pressed={filter === tab.value}
            onClick={() => {
              setFilter(tab.value);
              setPage(1);
            }}
          >
            <span>
              {tab.value === "all"
                ? "Total creators"
                : tab.value === "ready"
                  ? "Pictures ready"
                  : "Missing pictures"}
            </span>
            <strong className={"rb-pd-number " + tab.value}>
              {loading ? "—" : tab.count}
            </strong>
          </button>
        ))}
      </div>

      <section className="rb-sw-panel rb-pd-progress">
        <div className="rb-pd-progress-info">
          <div>
            <h2>Picture completion</h2>
            <p>
              {complete} of {creators.length} creators have pictures.
            </p>
          </div>
          <strong>{completion}%</strong>
        </div>

        <div
          className="rb-pd-progress-track"
          role="progressbar"
          aria-label="Picture completion"
          aria-valuenow={completion}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div style={{ width: completion + "%" }} />
        </div>
      </section>

      {error && (
        <div className="rb-sw-alert error" role="alert">
          {error}
        </div>
      )}

      <section className="rb-sw-panel">
        <div className="rb-sw-panel-header">
          <h2>Creator directory</h2>
          <p>View, upload and replace creator pictures.</p>
        </div>

        <div className="rb-pd-filters">
          <label>
            Search creators
            <input
              placeholder="Username or display name..."
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </label>

          <label>
            Agency
            <select
              value={agency}
              onChange={(event) => {
                setAgency(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All agencies</option>
              {agencies.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>

          <button
            className="rb-sw-secondary"
            onClick={() => {
              setSearch("");
              setAgency("");
              setFilter("all");
              setPage(1);
            }}
          >
            Reset filters
          </button>
        </div>

        <div className="rb-sw-tabs">
          {tabs.map((tab) => (
            <button
              key={tab.value}
              className={filter === tab.value ? "selected" : ""}
              aria-pressed={filter === tab.value}
              onClick={() => {
                setFilter(tab.value);
                setPage(1);
              }}
            >
              {tab.label}
              <span className="rb-pd-tab-count">{tab.count}</span>
            </button>
          ))}
        </div>

        {loading ? (
          <div className="rb-sw-empty">Loading creators...</div>
        ) : visible.length === 0 ? (
          <div className="rb-sw-empty">
            <div className="rb-sw-empty-icon">♙</div>
            <h3>No matching creators</h3>
            <p>Try changing your search or filters.</p>
          </div>
        ) : (
          <div className="rb-pd-table-scroll">
            <table className="rb-pd-table">
              <thead>
                <tr>
                  <th>Creator</th>
                  <th>Agency</th>
                  <th>Picture status</th>
                  <th>Last updated</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((creator) => {
                  const name = creator.username
                    ? "@" + creator.username.replace(/^@+/, "")
                    : creator.displayName || "Unnamed creator";

                  return (
                    <tr key={creator.userId}>
                      <td>
                        <div className="rb-pd-creator">
                          <div className={
                            "rb-pd-avatar " +
                            (creator.hasPicture ? "ready" : "")
                          }>
                            {name.replace(/^@/, "").slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <strong>{name}</strong>
                            {creator.displayName && creator.username && (
                              <small>{creator.displayName}</small>
                            )}
                          </div>
                        </div>
                      </td>

                      <td>{creator.agency}</td>

                      <td>
                        <span className={
                          "rb-pd-status " +
                          (creator.hasPicture ? "ready" : "missing")
                        }>
                          <i aria-hidden="true" />
                          {creator.hasPicture ? "Ready" : "Missing"}
                        </span>
                      </td>

                      <td className="rb-pd-date">
                        {creator.updatedAt
                          ? new Date(creator.updatedAt).toLocaleDateString()
                          : "—"}
                      </td>

                      <td>
                        <div className="rb-pd-row-actions">
                          {creator.hasPicture && (
                            <button
                              className="rb-sw-secondary"
                              onClick={() => void viewPicture(creator.userId)}
                            >
                              View
                            </button>
                          )}

                          <PictureUpload
                            creatorId={creator.userId}
                            hasPicture={creator.hasPicture}
                            onSaved={load}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <footer className="rb-pd-pagination">
          <span>
            {filtered.length
              ? "Showing " + ((current - 1) * pageSize + 1) +
                "–" + Math.min(current * pageSize, filtered.length) +
                " of " + filtered.length + " creators"
              : "0 matching creators"}
          </span>

          <div>
            <button
              className="rb-sw-secondary"
              disabled={current <= 1 || loading}
              onClick={() => setPage(current - 1)}
            >
              Previous
            </button>

            <span>Page {current} of {pages}</span>

            <button
              className="rb-sw-secondary"
              disabled={current >= pages || loading}
              onClick={() => setPage(current + 1)}
            >
              Next
            </button>
          </div>
        </footer>
      </section>

      {preview && (
        <div
          className="rb-pd-preview-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Creator picture preview"
          onKeyDown={(event) => {
            if (event.key === "Escape") setPreview("");
          }}
        >
          <div className="rb-pd-preview-panel">
            <header>
              <h2>Creator picture</h2>
              <button
                autoFocus
                className="rb-sw-secondary"
                onClick={() => setPreview("")}
              >
                Close
              </button>
            </header>

            <img src={preview} alt="Creator battle picture" />
          </div>
        </div>
      )}
    </main>
  );
}
