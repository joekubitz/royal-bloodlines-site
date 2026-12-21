"use client";

import Link from "next/link";

import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  makeProfile,
  peopleTitles,
  peopleSections,
  slugify,
  safeImage,
  validatePeople,
  type PersonProfile,
  type PeopleSection,
  type PeopleContent,
} from "@/app/lib/website/people";

const base = "/bloodline-arena/admin/website";

export default function PeopleEditor({
  section,
}: {
  section: PeopleSection;
}) {
  const [profiles, setProfiles] =
    useState<PersonProfile[]>([]);

  const [original, setOriginal] = useState("");
  const [selected, setSelected] = useState("");
  const [revision, setRevision] = useState(0);

  const [previews, setPreviews] =
    useState<Record<string, string>>({});

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");

  const busy = useRef(false);

  const endpoint = "/api/admin/website/" + section;

  const dirty =
    !loading &&
    original !== JSON.stringify(profiles);

  const profile = profiles.find(
    p => p.id === selected
  );

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");

      try {
        const response = await fetch(endpoint, {
          cache: "no-store",
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error);
        }

        if (cancelled) return;

        const content = data.content as PeopleContent;

        setProfiles(content.profiles);
        setOriginal(JSON.stringify(content.profiles));
        setRevision(data.revision);
        setPreviews(data.previews ?? {});
        setSelected(content.profiles[0]?.id ?? "");
      } catch (e) {
        if (!cancelled) {
          setError(
            e instanceof Error
              ? e.message
              : "Unable to load profiles."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [endpoint]);

  useEffect(() => {
    function warn(e: BeforeUnloadEvent) {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    }

    window.addEventListener("beforeunload", warn);

    return () =>
      window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function update(
    id: string,
    values: Partial<PersonProfile>
  ) {
    setProfiles(current =>
      current.map(p =>
        p.id === id ? { ...p, ...values } : p
      )
    );

    setMessage("");
  }

  function add() {
    const id = crypto.randomUUID();

    const item = makeProfile({
      id,
      name: "New profile",
      slug: "new-" + id.slice(0, 8),
      title: section === "agents"
        ? "Royals Bloodline Agent"
        : "Royals Bloodline Recruiter",
      sortOrder: profiles.length,
    });

    setProfiles(current => [...current, item]);
    setSelected(id);
    setSearch("");
  }

  function remove() {
    if (!profile || section === "leadership") return;

    if (!confirm(
      "Remove this profile from the draft? The public website will not change."
    )) return;

    const next = profiles
      .filter(p => p.id !== selected)
      .map((p, i) => ({ ...p, sortOrder: i }));

    setProfiles(next);
    setSelected(next[0]?.id ?? "");
  }

  function move(direction: number) {
    const index = profiles.findIndex(
      p => p.id === selected
    );

    const target = index + direction;

    if (
      index < 0 ||
      target < 0 ||
      target >= profiles.length
    ) return;

    const next = [...profiles];

    [next[index], next[target]] =
      [next[target], next[index]];

    setProfiles(
      next.map((p, i) => ({ ...p, sortOrder: i }))
    );
  }

  async function upload(file: File, id: string) {
    if (busy.current) return;

    busy.current = true;
    setUploading(true);
    setError("");
    setMessage("");

    try {
      const form = new FormData();
      form.append("file", file);

      const response = await fetch(
        endpoint + "/assets",
        {
          method: "POST",
          body: form,
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error);
      }

      setPreviews(current => ({
        ...current,
        [data.path]: data.preview,
      }));

      update(id, { imagePath: data.path });

      setMessage(
        "Photograph uploaded privately. Save the draft to retain this selection."
      );
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Upload failed."
      );
    } finally {
      setUploading(false);
      busy.current = false;
    }
  }

  async function save() {
    if (busy.current || !dirty) return;

    const content = { profiles };

    const validation = validatePeople(
      section,
      content
    );

    if (validation) {
      setError(validation);
      return;
    }

    busy.current = true;
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          content,
          revision,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error);
      }

      setRevision(data.revision);
      setOriginal(JSON.stringify(profiles));

      setMessage(
        "Private draft saved. Revision " +
        data.revision +
        ". Nothing has been published."
      );
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Save failed."
      );
    } finally {
      setSaving(false);
      busy.current = false;
    }
  }

  function photograph(p: PersonProfile) {
    if (p.imagePath) {
      return previews[p.imagePath] ?? "";
    }

    return safeImage(p.image) ? p.image : "";
  }

  function leave(e: React.MouseEvent) {
    if (
      dirty &&
      !confirm("Leave without saving your changes?")
    ) {
      e.preventDefault();
    }
  }

  const locked = saving || uploading || loading;

  return (
    <main className="wm-shell">
      <div className="wm-container">

        <Link href={base} onClick={leave}>
          ← Website Management
        </Link>

        <div className="wmp-header">
          <div>
            <span className="wm-eyebrow">
              WEBSITE MANAGEMENT / PEOPLE
            </span>

            <h1>{peopleTitles[section]}</h1>

            <p>
              Manage public profiles without changing
              the live website.
            </p>
          </div>

          <button
            className="wmp-primary"
            disabled={!dirty || locked}
            onClick={save}
          >
            {saving ? "Saving..." : "Save private draft"}
          </button>
        </div>

        <nav className="wmp-tabs">
          {peopleSections.map(key => (
            <Link
              key={key}
              href={base + "/" + key}
              onClick={leave}
              className={
                key === section ? "active" : ""
              }
            >
              {peopleTitles[key]}
            </Link>
          ))}
        </nav>

        <div className="wmp-status">
          <span>PRIVATE CONTENT STUDIO</span>

          <span>
            {dirty ? "Unsaved changes" :
              revision ? "Revision " + revision :
              "Default content"}
          </span>

          <span>Publishing locked</span>
        </div>

        {error && (
          <div className="wmp-error" role="alert">
            {error}
          </div>
        )}

        {message && (
          <div className="wmp-success" role="status">
            {message}
          </div>
        )}

        {loading ? (
          <div className="wmp-panel">
            Loading profiles...
          </div>
        ) : (
          <div className="wmp-layout">

            <aside className="wmp-panel">
              <div className="wmp-heading">
                <h2>Profiles</h2>
                <span>{profiles.length}</span>
              </div>

              {section !== "leadership" && (
                <>
                  <input
                    placeholder="Search profiles..."
                    value={search}
                    onChange={e =>
                      setSearch(e.target.value)
                    }
                  />

                  <button
                    className="wmp-primary"
                    disabled={locked}
                    onClick={add}
                  >
                    + Add profile
                  </button>
                </>
              )}

              <div className="wmp-list">
                {profiles.filter(p =>
                  p.name.toLowerCase().includes(
                    search.toLowerCase()
                  )
                ).map(p => (
                  <button
                    key={p.id}
                    disabled={locked}
                    onClick={() => setSelected(p.id)}
                    className={
                      "wmp-person " +
                      (p.id === selected ? "active" : "")
                    }
                  >
                    {photograph(p) ? (
                      <img
                        src={photograph(p)}
                        alt=""
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <span className="wmp-avatar">♛</span>
                    )}

                    <span>
                      <strong>{p.name}</strong>
                      <small>
                        {p.visible ? "Visible" : "Hidden"}
                      </small>
                    </span>
                  </button>
                ))}
              </div>
            </aside>

            {profile ? (
              <>
                <section className="wmp-panel">
                  <div className="wmp-heading">
                    <h2>Edit profile</h2>
                  </div>

                  <fieldset disabled={locked}>
                    <label>
                      Profile name
                      <input
                        value={profile.name}
                        onChange={e =>
                          update(profile.id, {
                            name: e.target.value,
                          })
                        }
                      />
                    </label>

                    <label>
                      Public title
                      <input
                        value={profile.title}
                        onChange={e =>
                          update(profile.id, {
                            title: e.target.value,
                          })
                        }
                      />
                    </label>

                    <label>
                      Profile URL identifier
                      <input
                        value={profile.slug}
                        onChange={e =>
                          update(profile.id, {
                            slug: slugify(e.target.value),
                          })
                        }
                      />
                    </label>

                    <label>
                      Short biography
                      <textarea
                        rows={3}
                        maxLength={1000}
                        value={profile.shortBio}
                        onChange={e =>
                          update(profile.id, {
                            shortBio: e.target.value,
                          })
                        }
                      />
                    </label>

                    <label>
                      Full biography
                      <textarea
                        rows={8}
                        maxLength={10000}
                        value={profile.bio}
                        onChange={e =>
                          update(profile.id, {
                            bio: e.target.value,
                          })
                        }
                      />
                    </label>

                    <label>
                      Recruitment link
                      <input
                        value={profile.joinLink}
                        placeholder="https://..."
                        onChange={e =>
                          update(profile.id, {
                            joinLink: e.target.value,
                          })
                        }
                      />
                    </label>

                    <label>
                      Profile photograph
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={e => {
                          const file = e.target.files?.[0];

                          if (file) upload(file, profile.id);

                          e.target.value = "";
                        }}
                      />
                    </label>

                    <small>
                      {uploading
                        ? "Uploading photograph..."
                        : "JPG, PNG or WebP · Maximum 5 MB"}
                    </small>

                    {profile.imagePath && (
                      <button
                        onClick={() =>
                          update(profile.id, {
                            imagePath: "",
                          })
                        }
                      >
                        Revert to original photograph
                      </button>
                    )}

                    <label className="wmp-checkbox">
                      <input
                        type="checkbox"
                        checked={profile.visible}
                        onChange={e =>
                          update(profile.id, {
                            visible: e.target.checked,
                          })
                        }
                      />
                      Visible after publication
                    </label>

                    {section !== "leadership" && (
                      <div className="wmp-actions">
                        <button onClick={() => move(-1)}>
                          ↑ Move up
                        </button>

                        <button onClick={() => move(1)}>
                          ↓ Move down
                        </button>

                        <button
                          className="wmp-danger"
                          onClick={remove}
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </fieldset>
                </section>

                <aside className="wmp-panel">
                  <div className="wmp-heading">
                    <h2>Profile preview</h2>
                  </div>

                  <div className="wmp-preview">
                    {photograph(profile) ? (
                      <img
                        src={photograph(profile)}
                        alt={profile.name}
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="wmp-placeholder">
                        ♛
                      </div>
                    )}

                    <div className="wmp-preview-content">
                      <small>
                        {profile.visible
                          ? "PUBLIC PROFILE PREVIEW"
                          : "HIDDEN PROFILE"}
                      </small>

                      <h2>{profile.name}</h2>
                      <span>{profile.title}</span>

                      <p>{profile.shortBio}</p>

                      {profile.joinLink && (
                        <div className="wmp-preview-cta">
                          Join under {profile.name} ↗
                        </div>
                      )}

                      {profile.bio && (
                        <p className="wmp-bio">
                          {profile.bio}
                        </p>
                      )}
                    </div>
                  </div>

                  <p className="wmp-note">
                    This is a private profile preview,
                    not the published website.
                  </p>
                </aside>
              </>
            ) : (
              <div className="wmp-panel">
                Select or add a profile.
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
