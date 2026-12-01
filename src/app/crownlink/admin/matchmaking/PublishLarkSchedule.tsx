"use client";

import { useState } from "react";

type PublicationPreview = {
  eventName: string;
  revision: string;
  recipientRevision: string;
  battleCount: number;
  agencyCount: number;
  connectedAgencyCount: number;
  recipientCount: number;
  missingAgencies: string[];
};

export default function PublishLarkSchedule({
  eventId,
}: {
  eventId: string;
}) {
  const [preview, setPreview] =
    useState<PublicationPreview | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function requestPublication(
    previewOnly: boolean
  ) {
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        "/api/admin/lark/battles/publish",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            eventId,
            preview: previewOnly,
            revision: previewOnly
              ? undefined
              : preview?.revision,
            recipientRevision: previewOnly
              ? undefined
              : preview?.recipientRevision,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        setPreview(null);

        throw new Error(
          result.error ?? "Publication failed."
        );
      }

      if (previewOnly) {
        setPreview(result);
      } else {
        setPreview(null);
        setSuccess(
          "Schedule queued for Lark publication."
        );
      }

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unexpected publication error."
      );
    } finally {
      setLoading(false);
    }
  }

  if (!eventId) return null;

  return (
    <div className="space-y-3 rounded-xl border border-amber-500/20 bg-black/20 p-4">

      <div>
        <h3 className="font-semibold text-amber-400">
          Lark Schedule Publication
        </h3>

        <p className="mt-1 text-sm text-zinc-400">
          Send the official battle schedule to connected
          agency groups in Lark.
        </p>
      </div>

      {!preview && (
        <button
          type="button"
          disabled={loading}
          onClick={() => requestPublication(true)}
          className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-500 disabled:opacity-50"
        >
          {loading
            ? "Checking schedule..."
            : "Publish Schedule to Lark"}
        </button>
      )}

      {preview && (
        <div className="space-y-4 rounded-lg border border-zinc-700 bg-zinc-900 p-4">

          <h4 className="font-semibold text-white">
            {preview.eventName}
          </h4>

          <div className="grid grid-cols-2 gap-3">

            {[
              ["Upcoming battles", preview.battleCount],
              ["Total agencies", preview.agencyCount],
              ["Connected agencies", preview.connectedAgencyCount],
              ["Lark groups", preview.recipientCount],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-lg bg-black/30 p-3"
              >
                <p className="text-xs text-zinc-400">
                  {label}
                </p>

                <p className="text-xl font-bold text-white">
                  {value}
                </p>
              </div>
            ))}

          </div>

          {preview.missingAgencies.length > 0 && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">

              <p className="text-sm font-semibold text-amber-400">
                These agencies will not receive the schedule:
              </p>

              <ul className="mt-2 list-disc pl-5 text-sm text-amber-200">
                {preview.missingAgencies.map(agency => (
                  <li key={agency}>{agency}</li>
                ))}
              </ul>

            </div>
          )}

          <p className="text-sm text-zinc-400">
            Each connected agency group will receive
            only its relevant upcoming battles.
          </p>

          <div className="flex flex-wrap gap-2">

            <button
              type="button"
              disabled={loading}
              onClick={() => requestPublication(false)}
              className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-500 disabled:opacity-50"
            >
              {loading
                ? "Publishing..."
                : "Confirm Publication"}
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => setPreview(null)}
              className="rounded-lg border border-zinc-600 px-4 py-2 text-sm text-zinc-300"
            >
              Cancel
            </button>

          </div>

        </div>
      )}

      {error && (
        <p className="text-sm text-red-400">
          {error}
        </p>
      )}

      {success && (
        <p className="text-sm text-green-400">
          {success}
        </p>
      )}

    </div>
  );
}
