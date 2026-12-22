"use client";

import "../flyers-v2.css";
import { useState } from "react";

export default function PictureUpload({
  creatorId,
  hasPicture,
  onSaved,
  disabled = false
}: {
  creatorId: string;
  hasPicture: boolean;
  onSaved: () => void | Promise<void>;
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function upload(file?: File) {
    if (!file) return;

    setBusy(true);
    setError("");

    try {
      if (file.size > 4 * 1024 * 1024) {
        throw new Error("Picture must be under 4 MB.");
      }

      const form = new FormData();
      form.append("creatorId", creatorId);
      form.append("photo", file);

      const response = await fetch(
        "/api/crownlink/flyers/pictures",
        { method: "POST", body: form }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Upload failed.");
      }

      await onSaved();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-1">
      <label className="inline-block cursor-pointer rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-300">
        {busy ? "Uploading..." : hasPicture ? "Replace Picture" : "Upload Picture"}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          disabled={busy || disabled}
          onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = "";
            void upload(file);
          }}
        />
      </label>
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}
