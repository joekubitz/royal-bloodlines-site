
"use client";

import { useState } from "react";
import { useParticipants } from "@livekit/components-react";
import { Track } from "livekit-client";

type Props = {
  classId: string;
  currentUserId: string;
  onClassEnded: () => void;
};

type Action = "mute" | "remove" | "end";

export default function InstructorControls({
  classId,
  currentUserId,
  onClassEnded,
}: Props) {
  const participants = useParticipants();

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function moderate(
    action: Action,
    targetId?: string,
    targetName?: string
  ) {
    if (busy) return;

    if (action === "remove") {
      const confirmed = window.confirm(
        `Remove ${targetName ?? "this participant"} from class?`
      );
      if (!confirmed) return;
    }

    if (action === "end") {
      const confirmed = window.confirm(
        "End this class for EVERYONE? All participants will be disconnected."
      );
      if (!confirmed) return;
    }

    setBusy(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch("/api/academy/moderate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          classId,
          action,
          targetId,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error ?? "Moderation action failed."
        );
      }

      setMessage(result.message ?? "Action completed.");

      if (action === "end") {
        onClassEnded();
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to complete action."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <aside className="border-b border-white/10 bg-[#15151b] p-4 text-white">
      <div className="mx-auto max-w-6xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-amber-400">
              👑 Instructor Controls
            </h2>
            <p className="text-xs text-gray-400">
              {participants.length} participants connected
            </p>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => moderate("end")}
            className="rounded-lg border border-red-500/50 bg-red-950/30 px-4 py-2 text-sm font-semibold text-red-300 hover:bg-red-900/40 disabled:opacity-50"
          >
            End Class for Everyone
          </button>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-lg border border-red-500/30 p-3 text-sm text-red-300"
          >
            {error}
          </p>
        )}

        {message && (
          <p
            role="status"
            className="rounded-lg border border-green-500/30 p-3 text-sm text-green-300"
          >
            {message}
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {participants.map((person) => {
            const isSelf = person.identity === currentUserId;
            const microphone = person.getTrackPublication(
              Track.Source.Microphone
            );

            return (
              <div
                key={person.identity}
                className="rounded-xl border border-white/10 bg-black/30 p-4"
              >
                <p className="truncate font-medium">
                  {person.name || "Academy Participant"}
                </p>

                <p className="mt-1 text-xs text-gray-400">
                  {isSelf ? "You" : "Participant"}
                </p>

                {!isSelf && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={
                        busy ||
                        !microphone ||
                        microphone.isMuted
                      }
                      onClick={() =>
                        moderate(
                          "mute",
                          person.identity,
                          person.name
                        )
                      }
                      className="rounded-lg border border-white/20 px-3 py-2 text-xs text-white hover:bg-white/10 disabled:opacity-40"
                    >
                      Mute Mic
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        moderate(
                          "remove",
                          person.identity,
                          person.name
                        )
                      }
                      className="rounded-lg border border-red-500/30 px-3 py-2 text-xs text-red-300 hover:bg-red-500/10 disabled:opacity-40"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
