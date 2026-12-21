"use client";

import Link from "next/link";
import EntryComparison from "./EntryComparison";
import { reviewPublication } from "@/app/lib/website/readiness";
import { useEffect, useRef, useState } from "react";
import {
  websiteSections,
  type WebsiteSectionKey,
} from "@/app/lib/website/sections";

type Content = Record<string, unknown>;

type Draft = {
  content: Content;
  revision: number;
  updated_at: string;
  updated_by: string | null;
};

type Published = {
  content: Content;
  version: number;
  published_at: string;
};

type Version = {
  version: number;
  content: Content;
  change_summary: string | null;
  action: string;
  restored_from_version: number | null;
  published_by: string | null;
  published_at: string;
};

type PublishingData = {
  section: string;
  publishingEnabled: boolean;
  databasePublishingEnabled: boolean;
  starterContent: Content | null;
  readiness: {
    severity: "error" | "warning";
    message: string;
  }[];
  draft: Draft | null;
  published: Published | null;
  versions: Version[];
};

function canonical(value: unknown): string {
  if (Array.isArray(value)) {
    return "[" + value.map(canonical).join(",") + "]";
  }

  if (value !== null && typeof value === "object") {
    const object = value as Record<string, unknown>;

    return "{" + Object.keys(object).sort().map(
      (key) =>
        JSON.stringify(key) + ":" + canonical(object[key])
    ).join(",") + "}";
  }

  return JSON.stringify(value) ?? "undefined";
}

function formatDate(value?: string | null) {
  if (!value) return "Not available";

  return new Date(value).toLocaleString("en-US", {
    timeZone: "America/Chicago",
    dateStyle: "medium",
    timeStyle: "short",
  }) + " CT";
}

function fieldLabel(key: string) {
  return key
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[-_]/g, " ")
    .replace(/^./, (letter) => letter.toUpperCase());
}

function ContentValue({ value }: { value: unknown }) {
  if (value === undefined) {
    return <span className="wpc-muted">Not available</span>;
  }

  if (value === null || value === "") {
    return <span className="wpc-muted">Empty</span>;
  }

  if (typeof value === "boolean") {
    return <span>{value ? "Enabled" : "Disabled"}</span>;
  }

  if (Array.isArray(value) || typeof value === "object") {
    return <pre>{JSON.stringify(value, null, 2)}</pre>;
  }

  return <span>{String(value)}</span>;
}

export default function PublishingCenter() {
  const [section, setSection] =
    useState<WebsiteSectionKey>("homepage");

  const [data, setData] =
    useState<PublishingData | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [changesOnly, setChangesOnly] = useState(true);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const actionLock = useRef(false);
  const [selectedVersion, setSelectedVersion] =
    useState<Version | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    setLoading(true);
    setError("");
    setData(null);
    setSelectedVersion(null);
    setNotes("");
    setActionError("");

    async function load() {
      try {
        const response = await fetch(
          "/api/admin/website/publishing?section=" +
            encodeURIComponent(section),
          {
            cache: "no-store",
            signal: controller.signal,
          }
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.error || "Unable to load section."
          );
        }

        if (!controller.signal.aborted) {
          setData(result);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load section."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => controller.abort();
  }, [section, reload]);

  const activeSection = websiteSections.find(
    (item) => item.key === section
  );

  const draftContent = data?.draft?.content ?? {};
  const liveContent =
    data?.published?.content ??
    data?.starterContent ??
    {};

  const baselineLabel = data?.published
    ? "Published CMS content"
    : data?.starterContent
      ? "Starter content"
      : "No comparison baseline";

  const hasBaseline = Boolean(
    data?.published || data?.starterContent
  );

  const keys = Array.from(new Set([
    ...Object.keys(draftContent),
    ...Object.keys(liveContent),
  ]));

  const changedKeys = keys.filter(
    (key) =>
      canonical(draftContent[key]) !==
      canonical(liveContent[key])
  );

  const displayedKeys =
    changesOnly ? changedKeys : keys;

  const enabled = Boolean(
    data?.publishingEnabled &&
    data.section === section &&
    !loading
  );

  const canPublish = Boolean(
    enabled &&
    data?.draft &&
    !busy &&
    !actionError &&
    !data.readiness.some(issue => issue.severity === "error") &&
    (!data.published || changedKeys.length > 0)
  );

  const canRestore = Boolean(
    enabled &&
    !busy &&
    !actionError &&
    selectedVersion &&
    data?.published &&
    selectedVersion.version !== data.published.version
  );

  async function submitPublication(
    action: "publish" | "restore"
  ) {
    if (!data || actionLock.current) return;

    if (action === "publish" && !canPublish) return;
    if (action === "restore" && !canRestore) return;

    const message = action === "publish"
      ? `Publish ${activeSection?.title} draft revision ${data.draft?.revision}? This will update the public website.`
      : `Restore ${activeSection?.title} version ${selectedVersion?.version}? This creates a new published version and preserves your saved draft.`;

    if (!window.confirm(message)) return;

    actionLock.current = true;
    setBusy(true);
    setActionError("");
    setActionMessage("");

    try {
      const response = await fetch(
        "/api/admin/website/publishing",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action,
            section,
            expectedRevision: data.draft?.revision ?? 0,
            expectedVersion: data.published?.version ?? 0,
            restoreVersion: selectedVersion?.version,
            notes,
            confirmed: true,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || result.success !== true) {
        throw new Error(
          result.error || "Publication could not be confirmed."
        );
      }

      setActionMessage(
        action === "publish"
          ? "Section published successfully."
          : "Historical version restored successfully."
      );

      setData(null);
      setReload(value => value + 1);

    } catch (error) {
      setActionError(
        (error instanceof Error
          ? error.message
          : "Publication could not be confirmed.") +
        " Refresh before trying again."
      );
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  }

  const editorPath =
    section === "homepage" ||
    section === "agents" ||
    section === "recruiters" ||
    section === "leadership"
      ? `/bloodline-arena/admin/website/${section}`
      : `/bloodline-arena/admin/website/content/${section}`;

  return (
    <main className="wpc-shell">
      <div className="wpc-container">
        <div className="wpc-topbar">
          <Link href="/bloodline-arena/admin/website">
            ← Website Management
          </Link>

          <span className="wpc-pill">
            {enabled ? "Publishing enabled" : "Publishing locked"}
          </span>
        </div>

        <header className="wpc-hero">
          <span className="wpc-eyebrow">
            ROYALS BLOODLINE • WEBSITE MANAGEMENT
          </span>

          <h1>Publishing Control Center</h1>

          <p>
            Review saved drafts, compare website content,
            and manage publication history.
          </p>
        </header>

        <div className="wpc-notice">
          <strong>
            {enabled
              ? "Publishing is enabled."
              : "Publishing is currently locked."}
          </strong>
          <p>
            {enabled
              ? "Review all changes carefully. Publishing updates the public website."
              : "You can review content and version history. Public website changes remain disabled."}
          </p>
        </div>

        <div className="wpc-layout">
          <aside className="wpc-panel wpc-sidebar">
            <h2>Website sections</h2>

            {websiteSections.map((item) => (
              <button
                key={item.key}
                type="button"
                className={
                  section === item.key
                    ? "wpc-section active"
                    : "wpc-section"
                }
                disabled={busy}
                onClick={() => {
                  setActionMessage("");
                  setData(null);
                  setSection(item.key);
                  setReload(value => value + 1);
                }}
              >
                <span>{item.symbol}</span>
                {item.title}
              </button>
            ))}
          </aside>

          <div className="wpc-main">
            <section className="wpc-panel">
              <div className="wpc-heading">
                <div>
                  <span className="wpc-eyebrow">
                    SELECTED SECTION
                  </span>
                  <h2>{activeSection?.title}</h2>
                </div>

                <button
                  type="button"
                  className="wpc-secondary"
                  onClick={() => setReload((n) => n + 1)}
                  disabled={loading || busy}
                >
                  Refresh
                </button>
              </div>

              <div className="wpc-metrics">
                <div>
                  <small>Draft revision</small>
                  <strong>
                    {loading ? "—" : data?.draft?.revision ?? "None"}
                  </strong>
                </div>

                <div>
                  <small>Published version</small>
                  <strong>
                    {loading ? "—" : data?.published?.version ?? "None"}
                  </strong>
                </div>

                <div>
                  <small>Changed fields</small>
                  <strong>
                    {loading || !hasBaseline || !data?.draft
                      ? "—"
                      : changedKeys.length}
                  </strong>
                </div>

                <div>
                  <small>History loaded</small>
                  <strong>
                    {loading ? "—" : data?.versions.length ?? 0}
                  </strong>
                </div>
              </div>

              <div className="wpc-actions">
                <Link
                  className="wpc-secondary"
                  href={editorPath}
                >
                  Open Content Studio ↗
                </Link>

                {activeSection && (
                  <Link
                    className="wpc-secondary"
                    href={activeSection.path}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    View current public page ↗
                  </Link>
                )}
              </div>
            </section>

            {loading && (
              <section className="wpc-panel">
                Loading publishing information…
              </section>
            )}

            {error && (
              <section className="wpc-panel wpc-error">
                {error}
              </section>
            )}

            {actionError && (
              <section className="wpc-panel wpc-error" role="alert">
                {actionError}
              </section>
            )}

            {actionMessage && (
              <section className="wpc-panel" role="status">
                {actionMessage}
              </section>
            )}

            {!loading && data && (
              <>
                <section className="wpc-panel">
                  <div className="wpc-heading">
                    <h2>Review changes</h2>

                    <label className="wpc-toggle">
                      <input
                        type="checkbox"
                        checked={changesOnly}
                        onChange={(event) =>
                          setChangesOnly(event.target.checked)
                        }
                      />
                      Changes only
                    </label>
                  </div>

                  {!data.draft ? (
                    <div className="wpc-empty">
                      No saved draft exists. Open the
                      Content Studio to begin editing.
                    </div>
                  ) : (
                    <>
                      <p className="wpc-muted">
                        Draft last saved:{" "}
                        {formatDate(data.draft.updated_at)}
                      </p>

                      {!data.published && (
                        <div className="wpc-notice">
                          {data.starterContent
                            ? "No CMS version has been published. Comparing your saved draft against the editor's starter content. This is not a verified comparison against the current public page."
                            : "No CMS version or starter comparison baseline is available. Entries below represent saved draft content, not confirmed changes to the public website."}
                        </div>
                      )}

                      {displayedKeys.length === 0 ? (
                        <div className="wpc-empty">
                          No differences found.
                        </div>
                      ) : (
                        <div className="wpc-comparison">
                          {displayedKeys.map((key) => (
                            <article key={key}>
                              <h3>{fieldLabel(key)}</h3>

                              {Array.isArray(draftContent[key]) &&
                              draftContent[key].every(
                                item => item !== null &&
                                  typeof item === "object" &&
                                  !Array.isArray(item)
                              ) ? (
                                <>
                                  {!hasBaseline && (
                                    <p className="wpc-muted wpc-baseline-note">
                                      Draft inventory only. Added status
                                      does not mean a newly recruited profile.
                                    </p>
                                  )}
                                  <EntryComparison
                                    before={
                                      Array.isArray(liveContent[key])
                                        ? liveContent[key]
                                        : []
                                    }
                                    after={draftContent[key]}
                                    changesOnly={changesOnly}
                                  />
                                </>
                              ) : (
                                <div className="wpc-compare-grid">
                                  <div>
                                    <small>{baselineLabel}</small>
                                    <ContentValue
                                      value={liveContent[key]}
                                    />
                                  </div>

                                  <div>
                                    <small>Saved draft</small>
                                    <ContentValue
                                      value={draftContent[key]}
                                    />
                                  </div>
                                </div>
                              )}
                            </article>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </section>

                <section className="wpc-panel">
                  <h2>Publication readiness</h2>

                  <p className="wpc-muted">
                    Review content issues before publication.
                    Additional validation is enforced by the server
                    and database.
                  </p>

                  {!data.draft ? (
                    <div className="wpc-empty">
                      Save a draft to review its readiness.
                    </div>
                  ) : (
                    <div className="wpc-readiness">
                      {(data.readiness ?? reviewPublication(data.section ?? '', data.draft?.content)).length === 0 && (
                        <div className="wpc-readiness-item passed">
                          No issues detected by preliminary checks.
                        </div>
                      )}

                      {(data.readiness ?? reviewPublication(data.section ?? '', data.draft?.content)).map((issue, index) => (
                        <div
                          key={index}
                          className={
                            "wpc-readiness-item " + issue.severity
                          }
                        >
                          <strong>
                            {issue.severity === "error"
                              ? "Blocking issue"
                              : "Review recommended"}
                          </strong>
                          <p>{issue.message}</p>
                        </div>
                      ))}

                      <div className="wpc-readiness-item warning">
                        <strong>Publishing safeguard</strong>
                        <p>
                          {enabled
                            ? "Publishing affects the public website immediately."
                            : "Publication remains locked by the release safeguards."}
                        </p>
                      </div>
                    </div>
                  )}
                </section>

                <section className="wpc-panel">
                  <h2>Publish section</h2>

                  <p className="wpc-muted">
                    Add a description of your changes
                    before publication.
                  </p>

                  <label className="wpc-label">
                    Publication notes
                    <textarea
                      value={notes}
                      onChange={(event) =>
                        setNotes(event.target.value)
                      }
                      disabled={busy}
                      maxLength={1000}
                      placeholder="Describe the changes..."
                      rows={4}
                    />
                  </label>

                  <div className="wpc-actions">
                    <button
                      type="button"
                      className="wpc-primary"
                      disabled={!canPublish}
                      onClick={() => void submitPublication("publish")}
                    >
                      {busy
                        ? "Processing…"
                        : enabled
                          ? "Publish section"
                          : "Publish section — locked"}
                    </button>

                    <small className="wpc-muted">
                      {notes.length}/1000 characters
                    </small>
                  </div>

                  <p className="wpc-muted">
                    Publication notes are saved in version history
                    when a publish or restore operation succeeds.
                  </p>
                </section>

                <section className="wpc-panel">
                  <h2>Version history</h2>

                  {data.versions.length === 0 ? (
                    <div className="wpc-empty">
                      No published versions yet.
                      History will appear after the first
                      successful publication.
                    </div>
                  ) : (
                    <div className="wpc-history">
                      {data.versions.map((version) => (
                        <article key={version.version}>
                          <div className="wpc-version-number">
                            V{version.version}
                          </div>

                          <div className="wpc-version-info">
                            <strong>
                              {version.action === "restore"
                                ? `Restored version ${version.restored_from_version}`
                                : "Published content"}
                            </strong>

                            <p>
                              {version.change_summary ||
                                "No publication notes"}
                            </p>

                            <small>
                              {formatDate(version.published_at)}
                            </small>

                            <small>
                              Administrator ID:{" "}
                              {version.published_by ??
                                "Unavailable"}
                            </small>

                            {version.version ===
                              data.published?.version && (
                              <span className="wpc-pill">
                                Current CMS version
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            className="wpc-secondary"
                            onClick={() =>
                              setSelectedVersion(version)
                            }
                          >
                            Review
                          </button>
                        </article>
                      ))}
                    </div>
                  )}

                  {selectedVersion && (
                    <div className="wpc-version-preview">
                      <div className="wpc-heading">
                        <h3>
                          Reviewing version{" "}
                          {selectedVersion.version}
                        </h3>

                        <button
                          type="button"
                          className="wpc-secondary"
                          onClick={() =>
                            setSelectedVersion(null)
                          }
                        >
                          Close
                        </button>
                      </div>

                      <ContentValue
                        value={selectedVersion.content}
                      />

                      <button
                        type="button"
                        className="wpc-primary"
                        disabled={!canRestore}
                        onClick={() => void submitPublication("restore")}
                      >
                        {busy
                          ? "Processing…"
                          : enabled
                            ? "Restore version"
                            : "Restore version — locked"}
                      </button>
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
