
"use client";

import { useState } from "react";
import type { ComponentProps } from "react";
import { useParams, useRouter } from "next/navigation";

import InstructorControls from "./InstructorControls";

import {
  PreJoin,
  LiveKitRoom,
  VideoConference,
  RoomAudioRenderer,
  ConnectionStateToast,
} from "@livekit/components-react";

import "@livekit/components-styles";

// Pre-join options from LiveKit.
type JoinChoices = Parameters<
  NonNullable<ComponentProps<typeof PreJoin>["onSubmit"]>
>[0];

type ClassroomConnection = {
  token: string;
  serverUrl: string;
  roomName: string;
  classMode: "interactive" | "webinar";
  isInstructor: boolean;
  canPublish: boolean;
  displayName: string;
  choices: JoinChoices;
  userId: string;
};

// Read the user identity from the issued LiveKit token.
// This is used for display purposes only.
// All moderation permissions are checked on the server.
function userIdFromToken(token: string): string {
  try {
    const payload = token.split(".")[1];

    if (!payload) return "";

    const base64 = payload
      .replace(/-/g, "+")
      .replace(/_/g, "/");

    const decoded = JSON.parse(
      atob(
        base64.padEnd(
          Math.ceil(base64.length / 4) * 4,
          "="
        )
      )
    );

    return typeof decoded.sub === "string"
      ? decoded.sub
      : "";
  } catch {
    return "";
  }
}

function isValidDisplayName(value: string): boolean {
  const name = value.trim();

  return (
    name.length >= 2 &&
    name.length <= 40 &&
    !/[\x00-\x1f\x7f]/.test(name) &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(name)
  );
}

export default function AcademyClassroomPage() {
  const params = useParams();
  const router = useRouter();

  const classId =
    typeof params.id === "string" ? params.id : "";

  const [connection, setConnection] =
    useState<ClassroomConnection | null>(null);

  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState("");
  const [nameError, setNameError] = useState("");

  async function joinClass(choices: JoinChoices) {
    if (connecting) return;

    const displayName = choices.username.trim();

    if (!isValidDisplayName(displayName)) {
      setNameError(
        "Please enter a display name between 2 and 40 characters. Do not use an email address."
      );
      return;
    }

    setNameError("");
    setError("");
    setConnecting(true);

    try {
      if (!classId) {
        throw new Error("Invalid classroom.");
      }

      const response = await fetch("/api/academy/token", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          classId,
          displayName,
        }),
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error ?? "Unable to join the classroom."
        );
      }

      if (!data.token || !data.serverUrl) {
        throw new Error(
          "Classroom connection information is missing."
        );
      }

      setConnection({
        token: data.token,
        serverUrl: data.serverUrl,
        roomName: data.roomName,
        classMode: data.classMode,
        isInstructor: Boolean(data.isInstructor),
        canPublish: Boolean(data.canPublish),
        displayName,
        choices,
        userId: userIdFromToken(data.token),
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to connect to the classroom."
      );
    } finally {
      setConnecting(false);
    }
  }

  // STEP 1: Show the lobby before joining LiveKit.
  if (!connection) {
    return (
      <main className="min-h-screen bg-[#09090d] px-4 py-10 text-white">
        <div className="mx-auto max-w-3xl space-y-6">
          <header className="text-center">
            <p className="text-sm font-semibold uppercase tracking-widest text-amber-400">
              Royals Bloodline
            </p>

            <h1 className="mt-3 text-3xl font-bold">
              👑 Royals Academy
            </h1>

            <p className="mt-3 text-gray-400">
              Set up your display name, camera, and microphone
              before entering the classroom.
            </p>
          </header>

          <div
            className="rounded-2xl border border-white/10 bg-[#15151b] p-5 sm:p-8"
            data-lk-theme="default"
          >
            <div className="mb-6">
              <h2 className="text-xl font-semibold">
                Ready to Join?
              </h2>

              <p className="mt-2 text-sm text-gray-400">
                Your chosen name will appear to other classroom
                participants instead of your email address.
              </p>
            </div>

            {(error || nameError) && (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-red-500/30 bg-red-950/30 p-4 text-sm text-red-200"
              >
                {error || nameError}
              </div>
            )}

            {connecting ? (
              <div
                role="status"
                className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-8 text-center"
              >
                <div className="text-3xl">👑</div>

                <h3 className="mt-3 text-lg font-semibold">
                  Joining Classroom...
                </h3>

                <p className="mt-2 text-sm text-gray-400">
                  Checking your account and classroom access.
                </p>
              </div>
            ) : (
              <PreJoin
                defaults={{
                  username: "",
                  audioEnabled: false,
                  videoEnabled: false,
                }}
                persistUserChoices={false}
                userLabel="Your Display Name"
                micLabel="Microphone"
                camLabel="Camera"
                joinLabel="Join Royals Academy Class"
                onValidate={(choices) => {
                  const valid = isValidDisplayName(
                    choices.username
                  );

                  setNameError(
                    valid
                      ? ""
                      : "Enter a name between 2 and 40 characters. Do not use an email address."
                  );

                  return valid;
                }}
                onSubmit={(choices) => {
                  void joinClass(choices);
                }}
                onError={(err) => {
                  setError(err.message);
                }}
              />
            )}

            <div className="mt-6 border-t border-white/10 pt-5">
              <p className="text-center text-xs text-gray-500">
                Your microphone and camera are off by default.
                You decide when to enable them.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              router.push("/crownlink/academy")
            }
            className="w-full rounded-xl border border-white/15 px-5 py-3 text-sm text-gray-300 transition hover:bg-white/5"
          >
            Back to Royals Academy
          </button>
        </div>
      </main>
    );
  }

  // STEP 2: Join the classroom with LiveKit.
  return (
    <main className="flex min-h-screen flex-col bg-[#09090d] text-white">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#15151b] px-5 py-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">
            Royals Bloodline
          </p>

          <h1 className="mt-1 text-xl font-bold">
            👑 Royals Academy Classroom
          </h1>

          <p className="mt-1 text-xs text-gray-400">
            {connection.classMode === "interactive"
              ? "Interactive Classroom"
              : "Webinar Classroom"}
            {" · "}
            {connection.isInstructor
              ? "Instructor"
              : "Participant"}
            {" · "}
            {connection.displayName}
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            router.push("/crownlink/academy")
          }
          className="rounded-lg border border-white/20 px-4 py-2 text-sm transition hover:bg-white/10"
        >
          Back to Academy
        </button>
      </header>

      {/* LiveKit Classroom */}
      <div className="relative min-h-[650px] flex-1">
        <LiveKitRoom
          token={connection.token}
          serverUrl={connection.serverUrl}
          connect={true}
          audio={
            connection.canPublish &&
            connection.choices.audioEnabled
              ? {
                  deviceId:
                    connection.choices.audioDeviceId,
                }
              : false
          }
          video={
            connection.canPublish &&
            connection.choices.videoEnabled
              ? {
                  deviceId:
                    connection.choices.videoDeviceId,
                }
              : false
          }
          onDisconnected={() => {
            router.push("/crownlink/academy");
          }}
          onError={(err) => {
            console.error(
              "ROYALS ACADEMY LIVEKIT ERROR:",
              err
            );

            setError(err.message);
            setConnection(null);
          }}
          data-lk-theme="default"
          style={{
            height: "calc(100vh - 100px)",
            minHeight: "650px",
          }}
        >
          {/* Instructor-only moderation controls */}
          {connection.isInstructor && (
            <InstructorControls
              classId={classId}
              currentUserId={connection.userId}
              onClassEnded={() => {
                router.push("/crownlink/academy");
              }}
            />
          )}

          {/* Standard LiveKit video controls */}
          <VideoConference />

          {/* Audio output */}
          <RoomAudioRenderer />

          {/* Connection notifications */}
          <ConnectionStateToast />
        </LiveKitRoom>
      </div>
    </main>
  );
}
