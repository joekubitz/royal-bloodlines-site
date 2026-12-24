"use client";


import "../../member-services.css";
import { useEffect, useState } from "react";
import Link from "next/link";

const endpoint = "/api/crownlink/profile/battle-picture";

export default function BattlePictureClient() {
  const [file, setFile] = useState<File | null>(null);
  const [current, setCurrent] = useState("");
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadPicture() {
    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      const data = await response.json();

      if (!response.ok) {
        if (response.status === 404) {
          setCurrent("");
          return;
        }
        throw new Error(data.error || "Unable to load picture.");
      }

      setCurrent(
        (typeof data.photo === "string" ? data.photo : "") ||
        data.url ||
        data.signedUrl ||
        data.signed_url ||
        data.photo?.url ||
        data.photo?.signedUrl ||
        data.photo?.signed_url ||
        data.photo_url ||
        ""
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load picture.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadPicture();
  }, []);

  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }

    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function upload() {
    if (!file || busy) return;

    setBusy(true);
    setError("");
    setMessage("");

    try {
      const form = new FormData();
      form.append("photo", file);

      const response = await fetch(endpoint, {
        method: "POST",
        body: form
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Upload failed.");
      }

      setFile(null);
      setMessage("Your profile picture has been saved.");
      await loadPicture();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }


  return (
    <main className="rb-service-workspace">
      <header className="rb-sw-header">
        <div>
          <p className="rb-sw-eyebrow">Account Settings</p>
          <h1>Profile Picture</h1>
          <p>Manage your profile and official battle flyer picture.</p>
        </div>
        <Link
          href="/bloodline-arena/profile/setup"
          className="rb-sw-secondary"
        >
          Back to Profile
        </Link>
      </header>

      <div className="rb-sw-picture-grid">
        <section className="rb-sw-panel">
          <div className="rb-sw-panel-header">
            <h2>{file ? "New picture preview" : "Current picture"}</h2>
            <p>{file ? "Save to apply your changes." : "Your account image."}</p>
          </div>

          <div className="rb-sw-picture-preview">
            <div className="rb-sw-picture-frame">
              {(file ? preview : current) ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={file ? preview : current}
                  alt="Profile picture preview"
                />
              ) : (
                <div className="rb-sw-empty">
                  <div className="rb-sw-empty-icon">♛</div>
                  <p>{loading ? "Loading..." : "No picture uploaded"}</p>
                </div>
              )}
            </div>
            <span className="rb-sw-picture-caption">
              {file ? "Unsaved changes" : current ? "Saved picture" : "No picture"}
            </span>
          </div>
        </section>

        <div className="rb-sw-picture-controls">
          <section className="rb-sw-panel">
            <div className="rb-sw-panel-header">
              <h2>Update your picture</h2>
              <p>Choose a clear image that represents you.</p>
            </div>

            <div className="rb-sw-upload">
              <label className="rb-sw-upload-label">
                <strong>Choose an image</strong>
                <span>JPEG, PNG or WebP · Up to 4 MB</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={busy}
                  onChange={(event) => {
                    const selected = event.target.files?.[0];
                    if (!selected) return;

                    setMessage("");
                    setError("");

                    if (selected.size > 4 * 1024 * 1024) {
                      setError("Please choose an image under 4 MB.");
                      event.target.value = "";
                      return;
                    }

                    setFile(selected);
                  }}
                />
              </label>

              {file && (
                <div className="rb-sw-file">
                  <strong>{file.name}</strong>
                  <span>{(file.size / 1024 / 1024).toFixed(2)} MB</span>
                </div>
              )}

              {message && (
                <div className="rb-sw-alert success" role="status">{message}</div>
              )}

              {error && (
                <div className="rb-sw-alert error" role="alert">{error}</div>
              )}

              <div className="rb-sw-actions">
                {file && (
                  <button
                    type="button"
                    className="rb-sw-secondary"
                    disabled={busy}
                    onClick={() => setFile(null)}
                  >
                    Discard
                  </button>
                )}
                <button
                  type="button"
                  className="rb-sw-primary"
                  disabled={!file || busy}
                  onClick={upload}
                >
                  {busy ? "Saving..." : "Save Profile Picture"}
                </button>
              </div>
            </div>
          </section>

          <section className="rb-sw-panel">
            <div className="rb-sw-panel-header">
              <h2>Picture recommendations</h2>
            </div>
            <div className="rb-sw-guidelines">
              <p>✓ Use a clear, well-lit picture of yourself.</p>
              <p>✓ Keep your face visible and centered.</p>
              <p>✓ Choose a high-quality image suitable for battle flyers.</p>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
