"use client";

import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  contentDefinitions,
  emptyContent,
  validateSectionContent,
  type ContentSection,
  type ContentEntry,
  type SectionContent,
  type ContentValue,
} from "@/app/lib/website/content";

function PrivateImage({
  section,
  path,
}: {
  section: ContentSection;
  path: string;
}) {
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;

    setUrl("");
    setFailed(false);

    if (!path) return;

    async function load() {
      try {
        const response = await fetch(
          "/api/admin/website/content/" +
          section +
          "/assets?path=" +
          encodeURIComponent(path),
          { cache: "no-store" }
        );

        const data = await response.json();

        if (!response.ok) throw new Error();

        if (active) {
          setUrl(data.url);
          setFailed(false);
        }
      } catch {
        if (active) setFailed(true);
      }
    }

    void load();

    const timer = window.setInterval(load, 240000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [section, path]);

  if (!path) return null;

  if (failed) {
    return <small>Image preview unavailable.</small>;
  }

  if (!url) return <small>Loading image...</small>;

  return <img
    className="wcs-image"
    src={url}
    alt="Private content preview"
  />;
}

export default function ContentStudio({
  section,
}: {
  section: ContentSection;
}) {
  const definition = contentDefinitions[section];

  const endpoint =
    "/api/admin/website/content/" + section;

  const [content, setContent] = useState<SectionContent>(
    emptyContent(section)
  );

  const [saved, setSaved] = useState<SectionContent>(
    emptyContent(section)
  );

  const [revision, setRevision] = useState(0);
  const [initialized, setInitialized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [mobile, setMobile] = useState(false);

  const busy = useRef(false);

  const dirty =
    JSON.stringify(content) !== JSON.stringify(saved);

  const supportsImages = [
    "hall-of-fame",
    "technology",
    "branding",
  ].includes(section);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const response = await fetch(endpoint, {
          cache: "no-store",
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Unable to load.");
        }

        const next = {
          ...emptyContent(section),
          ...data.content,
        };

        const invalid = validateSectionContent(section, next);

        if (invalid) throw new Error(invalid);

        if (active) {
          setContent(next);
          setSaved(next);
          setRevision(data.revision || 0);
          setInitialized(Boolean(data.initialized));
        }
      } catch (e) {
        if (active) {
          setLoadFailed(true);
          setError(
            e instanceof Error ? e.message : "Unable to load."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();

    return () => { active = false; };
  }, [endpoint, section]);

  useEffect(() => {
    function warn(event: BeforeUnloadEvent) {
      if (!dirty && !saving && !uploading) return;

      event.preventDefault();
      event.returnValue = "";
    }

    window.addEventListener("beforeunload", warn);

    return () =>
      window.removeEventListener("beforeunload", warn);
  }, [dirty, saving, uploading]);

  function update(key: string, value: ContentValue) {
    setContent(previous => ({
      ...previous,
      [key]: value,
    }));

    setMessage("");
  }

  function entries(key: string): ContentEntry[] {
    const value = content[key];
    return Array.isArray(value) ? value : [];
  }

  function addEntry(key: string) {
    update(key, [
      ...entries(key),
      {
        id: crypto.randomUUID(),
        title: "New entry",
        description: "",
        imagePath: "",
        link: "",
        visible: true,
      },
    ]);
  }

  function editEntry(
    key: string,
    id: string,
    patch: Partial<ContentEntry>
  ) {
    setContent(previous => {
      const current = previous[key];

      if (!Array.isArray(current)) return previous;

      return {
        ...previous,
        [key]: current.map(entry =>
          entry.id === id ? { ...entry, ...patch } : entry
        ),
      };
    });

    setMessage("");
  }

  function moveEntry(
    key: string,
    index: number,
    direction: number
  ) {
    const list = [...entries(key)];
    const target = index + direction;

    if (target < 0 || target >= list.length) return;

    [list[index], list[target]] =
      [list[target], list[index]];

    update(key, list);
  }

  async function upload(
    file: File,
    onComplete: (path: string) => void
  ) {
    if (busy.current) return;

    busy.current = true;
    setUploading(true);
    setError("");

    try {
      const form = new FormData();
      form.append("file", file);

      const response = await fetch(endpoint + "/assets", {
        method: "POST",
        body: form,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Upload failed.");
      }

      onComplete(data.path);

      setMessage("Image uploaded. Save your draft to retain it.");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Upload failed."
      );
    } finally {
      busy.current = false;
      setUploading(false);
    }
  }

  async function save() {
    if (busy.current || loadFailed) return;

    setError("");
    setMessage("");

    const validation = validateSectionContent(
      section,
      content
    );

    if (validation) {
      setError(validation);
      return;
    }

    busy.current = true;
    setSaving(true);

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, revision }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Save failed.");
      }

      setSaved(content);
      setRevision(data.revision);
      setInitialized(true);

      setMessage(
        "Private draft saved. Revision " + data.revision + "."
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Save failed."
      );
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  function imageControl(
    path: string,
    onChange: (path: string) => void
  ) {
    return (
      <div className="wcs-upload">
        <PrivateImage section={section} path={path} />

        <label>
          Upload image
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={uploading || saving}
            onChange={event => {
              const file = event.target.files?.[0];
              if (file) void upload(file, onChange);
              event.target.value = "";
            }}
          />
        </label>

        <small>JPG, PNG or WebP. Maximum 5 MB.</small>

        {path && (
          <button
            type="button"
            onClick={() => onChange("")}
          >
            Remove image
          </button>
        )}
      </div>
    );
  }

  return (
    <main className="wcs-shell">
      <div className="wcs-container">
        <div className="wcs-top">
          <Link
            href="/bloodline-arena/admin/website"
            onClick={event => {
              if (
                (dirty || saving || uploading) &&
                !window.confirm("Leave with unfinished changes?")
              ) {
                event.preventDefault();
              }
            }}
          >
            ← Website Management
          </Link>

          <span className="wcs-status">
            {dirty ? "Unsaved changes" : "Private workspace"}
          </span>
        </div>

        <header className="wcs-hero">
          <div>
            <small>ROYALS BLOODLINE · CONTENT STUDIO</small>
            <h1>{definition.title}</h1>
            <p>{definition.description}</p>
          </div>

          <button
            className="wcs-primary"
            disabled={
              loading || loadFailed || saving ||
              uploading || !dirty
            }
            onClick={save}
          >
            {saving ? "Saving..." : "Save private draft"}
          </button>
        </header>

        <div className="wcs-notice">
          Publishing is locked. Changes made here do not
          affect the public website.
        </div>


        {section === "requirements" && (
          <div className="wcs-notice">
            <strong>Operational requirements are unchanged.</strong>
            <p>
              Age: 18+. Location: United States or Canada.
              Membership: $0. No agency minimum follower count.
              Monthly activity: 12 LIVE days and 25 LIVE hours.
              Editing public explanations does not change
              eligibility or compliance rules.
            </p>
          </div>
        )}

        {section === "application" && (
          <div className="wcs-notice">
            This editor controls introductory messaging only.
            Application questions, required answers, eligibility
            checks and submission processing remain separate.
          </div>
        )}

{!initialized && !loading && !loadFailed && (
          <div className="wcs-notice">
            You are viewing starter content. Saving your changes
            creates a private draft. The current public page
            remains unchanged.
          </div>
        )}

        {error && (
          <div className="wcs-error" role="alert">
            {error}
          </div>
        )}

        {message && (
          <div className="wcs-success" role="status">
            {message}
          </div>
        )}

        {loading ? (
          <div className="wcs-panel">Loading content...</div>
        ) : loadFailed ? (
          <div className="wcs-panel">
            <button onClick={() => window.location.reload()}>
              Retry loading
            </button>
          </div>
        ) : (
          <div className="wcs-layout">
            <aside className="wcs-sidebar">
              <small>CONTENT SECTIONS</small>

              {definition.fields.map(field => (
                <a
                  key={field.key}
                  href={"#field-" + field.key}
                >
                  {field.label}
                </a>
              ))}

              <hr />

              <small>DRAFT INFORMATION</small>
              <p>{revision === 0 ? "Default content" : "Revision " + revision}</p>

              <button
                disabled={!dirty || saving || uploading}
                onClick={() => {
                  if (window.confirm("Discard unsaved changes?")) {
                    setContent(saved);
                    setError("");
                    setMessage("");
                  }
                }}
              >
                Discard changes
              </button>
            </aside>

            <fieldset
              className="wcs-fields"
              disabled={saving || uploading}
            >
              {definition.fields.map(field => (
                <section
                  className="wcs-panel"
                  id={"field-" + field.key}
                  key={field.key}
                >
                  <h2>{field.label}</h2>

                  {field.type === "text" && (
                    <input
                      aria-label={field.label}
                      value={String(content[field.key] ?? "")}
                      maxLength={240}
                      onChange={event =>
                        update(field.key, event.target.value)
                      }
                    />
                  )}

                  {field.type === "textarea" && (
                    <textarea
                      aria-label={field.label}
                      rows={5}
                      maxLength={10000}
                      value={String(content[field.key] ?? "")}
                      onChange={event =>
                        update(field.key, event.target.value)
                      }
                    />
                  )}

                  {field.type === "boolean" && (
                    <label className="wcs-toggle">
                      <input
                        type="checkbox"
                        checked={content[field.key] === true}
                        onChange={event =>
                          update(field.key, event.target.checked)
                        }
                      />
                      Enabled
                    </label>
                  )}

                  {field.type === "image" &&
                    imageControl(
                      String(content[field.key] || ""),
                      path => update(field.key, path)
                    )
                  }

                  {field.type === "list" && (
                    <>
                      <div className="wcs-list-header">
                        <small>
                          {entries(field.key).length} entries
                        </small>

                        <button
                          disabled={entries(field.key).length >= 200}
                          onClick={() => addEntry(field.key)}
                        >
                          + Add entry
                        </button>
                      </div>

                      {entries(field.key).map((entry, index) => (
                        <details
                          className="wcs-entry"
                          key={entry.id}
                        >
                          <summary>
                            {index + 1}. {entry.title || "Untitled"}
                            {!entry.visible && " · Hidden"}
                          </summary>

                          <div className="wcs-entry-body">
                            <label>
                              Title
                              <input
                                maxLength={240}
                                value={entry.title}
                                onChange={event =>
                                  editEntry(field.key, entry.id, {
                                    title: event.target.value,
                                  })
                                }
                              />
                            </label>

                            <label>
                              Description
                              <textarea
                                rows={4}
                                maxLength={10000}
                                value={entry.description}
                                onChange={event =>
                                  editEntry(field.key, entry.id, {
                                    description: event.target.value,
                                  })
                                }
                              />
                            </label>

                            <label>
                              Link (optional)
                              <input
                                maxLength={2000}
                                value={entry.link}
                                placeholder="https://..."
                                onChange={event =>
                                  editEntry(field.key, entry.id, {
                                    link: event.target.value,
                                  })
                                }
                              />
                            </label>

                            {supportsImages &&
                              imageControl(
                                entry.imagePath,
                                path => editEntry(
                                  field.key,
                                  entry.id,
                                  { imagePath: path }
                                )
                              )
                            }

                            <label className="wcs-toggle">
                              <input
                                type="checkbox"
                                checked={entry.visible}
                                onChange={event =>
                                  editEntry(field.key, entry.id, {
                                    visible: event.target.checked,
                                  })
                                }
                              />
                              Visible after publication
                            </label>

                            <div className="wcs-actions">
                              <button
                                disabled={index === 0}
                                onClick={() =>
                                  moveEntry(field.key, index, -1)
                                }
                              >
                                ↑ Move up
                              </button>

                              <button
                                disabled={
                                  index === entries(field.key).length - 1
                                }
                                onClick={() =>
                                  moveEntry(field.key, index, 1)
                                }
                              >
                                ↓ Move down
                              </button>

                              <button
                                className="wcs-danger"
                                onClick={() => {
                                  if (window.confirm("Remove this entry?")) {
                                    update(
                                      field.key,
                                      entries(field.key).filter(
                                        item => item.id !== entry.id
                                      )
                                    );
                                  }
                                }}
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        </details>
                      ))}
                    </>
                  )}
                </section>
              ))}
            </fieldset>

            <aside className="wcs-preview-panel">
              <div className="wcs-preview-toolbar">
                <strong>Live content preview</strong>

                <div className="wcs-actions">
                  <button
                    aria-pressed={!mobile}
                    onClick={() => setMobile(false)}
                  >
                    Desktop
                  </button>

                  <button
                    aria-pressed={mobile}
                    onClick={() => setMobile(true)}
                  >
                    Mobile
                  </button>
                </div>
              </div>

              <div className={
                "wcs-preview" + (mobile ? " mobile" : "")
              }>
                <div className="wcs-preview-brand">
                  ♛ ROYALS BLOODLINE
                </div>

                {content.enabled === false ? (
                  <p>This section is hidden in the draft.</p>
                ) : (
                  <>
                    {content.announcementEnabled === true && (
                      <div className="wcs-announcement">
                        {String(content.announcementText || "")}
                      </div>
                    )}

                    {typeof content.logoPath === "string" && (
                      <PrivateImage
                        section={section}
                        path={content.logoPath}
                      />
                    )}

                    <small>
                      {String(content.eyebrow || "ROYALS BLOODLINE")}
                    </small>

                    <h2>
                      {String(
                        content.headline ||
                        content.brandName ||
                        definition.title
                      )}
                    </h2>

                    {content.tagline && (
                      <h3>{String(content.tagline)}</h3>
                    )}

                    <p>{String(content.description || "")}</p>

                    {definition.fields
                      .filter(field => field.type === "list")
                      .map(field => (
                        <div
                          className="wcs-preview-group"
                          key={field.key}
                        >
                          <h3>{field.label}</h3>

                          {entries(field.key)
                            .filter(entry => entry.visible)
                            .map(entry => (
                              <article key={entry.id}>
                                <PrivateImage
                                  section={section}
                                  path={entry.imagePath}
                                />

                                <strong>{entry.title}</strong>
                                <p>{entry.description}</p>

                                {entry.link && (
                                  <small>Link configured</small>
                                )}
                              </article>
                            ))}
                        </div>
                      ))}

                    {content.ctaText && (
                      <div className="wcs-preview-cta">
                        {String(content.ctaText)}
                      </div>
                    )}

                    {content.successMessage && (
                      <article>
                        <small>SUBMISSION MESSAGE</small>
                        <p>{String(content.successMessage)}</p>
                      </article>
                    )}

                    {content.footerText && (
                      <footer>{String(content.footerText)}</footer>
                    )}
                  </>
                )}
              </div>

              <p className="wcs-preview-note">
                Illustrative preview. The actual public page
                layout is not connected to this draft.
              </p>
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}
