"use client";

import Link from "next/link";
import { useEffect, useState, useRef } from "react";
import {
  homepageDefaults,
  homepageGroups,
  normalizeHomepage,
  validateHomepage,
  type HomepageContent,
  type HomepageKey,
} from "@/app/lib/website/homepage";

const endpoint = "/api/admin/website/homepage";

export default function HomepageEditor() {
  const [content, setContent] = useState<HomepageContent>(homepageDefaults);
  const [saved, setSaved] = useState<HomepageContent>(homepageDefaults);
  const [revision, setRevision] = useState(0);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [activeGroup, setActiveGroup] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [mobilePreview, setMobilePreview] = useState(false);
  const savingRef = useRef(false);

  const dirty = JSON.stringify(content) !== JSON.stringify(saved);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch(endpoint, {
          cache: "no-store",
          credentials: "same-origin",
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Unable to load draft.");
        }

        if (cancelled) return;

        const initial = normalizeHomepage(data.content);

        setContent(initial);
        setSaved(initial);
        setRevision(data.revision);
        setUpdatedAt(data.updatedAt);
        setLoaded(true);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Unable to load draft.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    function beforeUnload(event: BeforeUnloadEvent) {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = "";
    }

    window.addEventListener("beforeunload", beforeUnload);

    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
    };
  }, [dirty]);

  function update(key: HomepageKey, value: string | boolean) {
    setContent(previous => ({ ...previous, [key]: value }));
    setMessage("");
    setError("");
  }

  async function saveDraft() {
    if (!loaded || savingRef.current || !dirty) return;

    setError("");
    setMessage("");

    let validated;

    try {
      validated = validateHomepage(content);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Check your content.");
      return;
    }

    savingRef.current = true;
    setSaving(true);

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: validated,
          revision,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Unable to save draft.");
      }

      setSaved(validated);
      setRevision(data.revision);
      setUpdatedAt(data.updated_at);
      setMessage("Private draft saved successfully. Nothing has been published.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save draft.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function resetDefaults() {
    if (!window.confirm("Replace the current editor values with the original homepage content? This will not publish anything.")) return;

    setContent({ ...homepageDefaults });
    setMessage("");
    setError("");
  }

  function discardChanges() {
    if (!window.confirm("Discard your unsaved changes?")) return;

    setContent({ ...saved });
    setMessage("");
    setError("");
  }

  const group = homepageGroups[activeGroup];

  return (
    <main className="wm-shell">
      <div className="wm-container">

        <div className="wm-topbar">
          <Link
            href="/bloodline-arena/admin/website"
            onClick={event => {
              if (dirty && !window.confirm("Leave without saving your changes?")) {
                event.preventDefault();
              }
            }}
          >
            ← Website Management
          </Link>
          <span className="wm-pill">Private draft workspace</span>
        </div>

        <header className="wm-hero">
          <div className="wm-eyebrow">CONTENT STUDIO / HOMEPAGE</div>
          <div className="wm-hero-row">
            <div>
              <h1>Homepage Editor</h1>
              <p>Edit the first impression of Royals Bloodline.</p>
            </div>
            <span className="wm-pill">Publishing locked</span>
          </div>
        </header>

        {loading ? (
          <div className="wm-panel">Loading homepage content...</div>
        ) : !loaded ? (
          <div className="wm-panel">
            <p role="alert">{error}</p>
            <button onClick={() => window.location.reload()}>Retry</button>
          </div>
        ) : (
          <>
            <div className="wme-toolbar">
              <div>
                <strong>{dirty ? "Unsaved changes" : revision ? "Draft saved" : "Original content"}</strong>
                <small>
                  Revision {revision}
                  {updatedAt && " · " + new Date(updatedAt).toLocaleString()}
                </small>
              </div>

              <div className="wme-toolbar-actions">
                <button
                  className="wme-secondary"
                  disabled={!dirty || saving}
                  onClick={discardChanges}
                >
                  Discard changes
                </button>
                <button
                  className="wme-primary"
                  disabled={!dirty || saving}
                  onClick={saveDraft}
                >
                  {saving ? "Saving..." : "Save draft"}
                </button>
              </div>
            </div>

            {message && <div className="wme-message" role="status">{message}</div>}
            {error && <div className="wme-error" role="alert">{error}</div>}

            <div className="wme-layout">

              <aside className="wme-sidebar">
                <div className="wm-eyebrow">PAGE SECTIONS</div>

                {homepageGroups.map((item, index) => (
                  <button
                    key={item.title}
                    type="button"
                    className={activeGroup === index ? "active" : ""}
                    aria-pressed={activeGroup === index}
                    onClick={() => setActiveGroup(index)}
                  >
                    <span>{String(index + 1).padStart(2, "0")}</span>
                    {item.title}
                  </button>
                ))}

                <button
                  className="wme-reset"
                  disabled={saving}
                  onClick={resetDefaults}
                >
                  Restore original content
                </button>
              </aside>

              <section className="wme-fields">
                <div className="wm-eyebrow">EDIT CONTENT</div>
                <h2>{group.title}</h2>
                <p>{group.description}</p>

                <fieldset disabled={saving}>
                  {group.fields.map(([key, label]) => {
                    const value = content[key];

                    if (typeof value === "boolean") {
                      return (
                        <label className="wme-toggle" key={key}>
                          <span>{label}</span>
                          <input
                            type="checkbox"
                            checked={value}
                            onChange={event => update(key, event.target.checked)}
                          />
                        </label>
                      );
                    }

                    const long = key.endsWith("Description");

                    return (
                      <label className="wme-field" key={key}>
                        <span>{label}</span>
                        {long ? (
                          <textarea
                            rows={5}
                            maxLength={1200}
                            value={value}
                            onChange={event => update(key, event.target.value)}
                          />
                        ) : (
                          <input
                            type="text"
                            maxLength={240}
                            value={value}
                            onChange={event => update(key, event.target.value)}
                          />
                        )}
                        <small>{value.length} / {long ? 1200 : 240}</small>
                      </label>
                    );
                  })}
                </fieldset>

                <div className="wme-section-navigation">
                  <button
                    className="wme-secondary"
                    disabled={activeGroup === 0}
                    onClick={() => setActiveGroup(value => value - 1)}
                  >
                    ← Previous
                  </button>
                  <button
                    className="wme-secondary"
                    disabled={activeGroup === homepageGroups.length - 1}
                    onClick={() => setActiveGroup(value => value + 1)}
                  >
                    Next →
                  </button>
                </div>
              </section>

              <section className="wme-preview-panel">
                <div className="wme-preview-header">
                  <div>
                    <div className="wm-eyebrow">LIVE CONTENT PREVIEW</div>
                    <strong>Homepage</strong>
                  </div>
                  <div className="wme-preview-switch">
                    <button
                      aria-pressed={!mobilePreview}
                      onClick={() => setMobilePreview(false)}
                    >
                      Desktop
                    </button>
                    <button
                      aria-pressed={mobilePreview}
                      onClick={() => setMobilePreview(true)}
                    >
                      Mobile
                    </button>
                  </div>
                </div>

                <div className={"wme-preview " + (mobilePreview ? "mobile" : "")}>
                  <div className="wme-preview-brand">♛ ROYALS BLOODLINE</div>

                  {content.announcementEnabled && (
                    <div className="wme-announcement">{content.announcementText}</div>
                  )}

                  <div className="wme-preview-hero">
                    <small>{content.heroEyebrow}</small>
                    <h2>{content.heroHeadline}<span>{content.heroAccent}</span></h2>
                    <p>{content.heroDescription}</p>
                    <div className="wme-preview-buttons">
                      <span>{content.heroPrimaryButton} ↗</span>
                      <span>{content.heroSecondaryButton}</span>
                    </div>
                    <img src="/rb-logo.jpg" alt="Royals Bloodline" />
                  </div>

                  {content.aboutEnabled && (
                    <div className="wme-preview-section">
                      <small>{content.aboutKicker}</small>
                      <h3>{content.aboutHeadline}</h3>
                      <p>{content.aboutDescription}</p>
                    </div>
                  )}

                  {content.technologyEnabled && (
                    <div className="wme-preview-section">
                      <small>{content.technologyKicker}</small>
                      <h3>{content.technologyHeadline}</h3>
                      <h4>{content.technologyAccent}</h4>
                      <p>{content.technologyDescription}</p>
                      <div className="wme-preview-button">{content.technologyButton} ↗</div>
                    </div>
                  )}

                  {content.diamondClubEnabled && (
                    <div className="wme-preview-section">
                      <small>{content.diamondClubKicker}</small>
                      <h3>{content.diamondClubHeadline}</h3>
                      <p>{content.diamondClubDescription}</p>
                      <div className="wme-preview-button">{content.diamondClubButton} ↗</div>
                    </div>
                  )}

                  {content.founderEnabled && (
                    <div className="wme-preview-section">
                      <img
                        className="wme-founder-photo"
                        src="/leadership/camerakings.png"
                        alt="Royals Bloodline founder"
                      />
                      <small>{content.founderKicker}</small>
                      <h3>{content.founderHeadline}</h3>
                      <h4>{content.founderName}</h4>
                      <p>{content.founderDescription}</p>
                      <div className="wme-preview-button">{content.founderButton} ↗</div>
                    </div>
                  )}

                  {content.journeyEnabled && (
                    <div className="wme-preview-section">
                      <small>{content.journeyKicker}</small>
                      <h3>{content.journeyHeadline}</h3>
                      {[
                        [content.journeyStep1Title, content.journeyStep1Description],
                        [content.journeyStep2Title, content.journeyStep2Description],
                        [content.journeyStep3Title, content.journeyStep3Description],
                      ].map(([title, description], index) => (
                        <div className="wme-preview-step" key={index}>
                          <small>0{index + 1} /</small>
                          <strong>{title}</strong>
                          <p>{description}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="wme-preview-section wme-preview-final">
                    <small>{content.finalKicker}</small>
                    <h3>{content.finalHeadline}</h3>
                    <p>{content.finalDescription}</p>
                    <div className="wme-preview-buttons">
                      <span>{content.finalPrimaryButton} ↗</span>
                      <span>{content.finalSecondaryButton}</span>
                    </div>
                  </div>
                </div>

                <p className="wme-preview-note">
                  Content preview only. Your public website remains unchanged.
                </p>
              </section>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
