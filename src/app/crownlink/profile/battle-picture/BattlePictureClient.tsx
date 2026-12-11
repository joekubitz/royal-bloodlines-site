"use client";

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
    <main style={{
      minHeight: "100vh",
      background: "radial-gradient(ellipse at top, #351511, #080808 65%)",
      color: "#fff",
      padding: "32px 16px"
    }}>
      <div style={{ maxWidth: 650, margin: "0 auto" }}>
        <Link href="/bloodline-arena/profile/setup"
          style={{ color: "#d9b15c", textDecoration: "none" }}>
          ← Back to Profile
        </Link>

        <header style={{ margin: "30px 0" }}>
          <p style={{
            color: "#c99732",
            letterSpacing: 3,
            fontSize: 11,
            fontWeight: 800
          }}>
            ROYALS FLYER STUDIO
          </p>
          <h1 style={{ fontSize: 36, margin: "8px 0" }}>
            Your Profile Picture
          </h1>
          <p style={{ color: "#aaa", lineHeight: 1.6 }}>
            Personalize your Royals Bloodline account. Upload a clear
            picture of yourself for your profile and official event flyers.
          </p>
        </header>

        <section style={{
          border: "1px solid #574422",
          borderRadius: 24,
          padding: 24,
          background: "#141211"
        }}>
          <div style={{
            width: "100%",
            maxWidth: 320,
            aspectRatio: "1",
            borderRadius: 20,
            border: "2px dashed #84672e",
            background: "#090909",
            overflow: "hidden",
            margin: "0 auto 24px",
            display: "grid",
            placeItems: "center"
          }}>
            {preview || current ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={preview || current}
                alt="Your profile picture"
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover"
                }}
              />
            ) : (
              <div style={{ textAlign: "center", color: "#c99732" }}>
                <div style={{ fontSize: 48 }}>♛</div>
                {loading ? "Loading picture..." : "No profile picture yet"}
              </div>
            )}
          </div>

          <label style={{
            display: "block",
            padding: 15,
            border: "1px solid #84672e",
            borderRadius: 12,
            textAlign: "center",
            cursor: "pointer",
            color: "#d9b15c",
            fontWeight: 800
          }}>
            {file ? "Choose a Different Picture" : "Choose Picture"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy}
              style={{ display: "none" }}
              onChange={event => {
                const selected = event.target.files?.[0];
                if (!selected) return;

                setMessage("");
                setError("");

                if (selected.size > 4 * 1024 * 1024) {
                  setError("Please choose an image under 4 MB.");
                  return;
                }

                setFile(selected);
              }}
            />
          </label>

          <button
            type="button"
            onClick={upload}
            disabled={!file || busy}
            style={{
              width: "100%",
              marginTop: 12,
              padding: 15,
              border: 0,
              borderRadius: 12,
              background: "#c99732",
              color: "#111",
              fontWeight: 900,
              opacity: !file || busy ? 0.45 : 1,
              cursor: !file || busy ? "default" : "pointer"
            }}
          >
            {busy ? "Saving Picture..." : "Save Profile Picture"}
          </button>

          {error && <p role="alert" style={{ color: "#ff9999" }}>{error}</p>}
          {message && <p role="status" style={{ color: "#86d9a0" }}>{message}</p>}

          <div style={{
            marginTop: 24,
            padding: 16,
            background: "#1d1912",
            borderRadius: 12,
            color: "#bbb",
            fontSize: 13,
            lineHeight: 1.8
          }}>
            <strong style={{ color: "#d9b15c" }}>Picture guidelines</strong>
            <div>• Use a clear, well-lit picture of yourself.</div>
            <div>• Keep your face near the center.</div>
            <div>• Avoid screenshots, text and heavy filters.</div>
            <div>• Only upload pictures you have permission to use.</div>
            <div>• This picture will be used for your profile and eligible battle flyers.</div>
          </div>
        </section>
      </div>
    </main>
  );
}
