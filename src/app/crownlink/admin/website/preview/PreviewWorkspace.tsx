"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  websiteSections,
  type WebsiteSectionKey,
} from "@/app/lib/website/sections";
import "./preview.css";

const devices = [
  { label: "Desktop", width: 1440 },
  { label: "Tablet", width: 768 },
  { label: "Mobile", width: 390 },
] as const;

type Profile = {
  slug: string;
  name: string;
};

export default function PreviewWorkspace() {
  const [section, setSection] =
    useState<WebsiteSectionKey>("homepage");

  const [mode, setMode] =
    useState<"draft" | "live">("draft");

  const [device, setDevice] = useState<number>(1440);
  const [refresh, setRefresh] = useState(0);
  const [fit, setFit] = useState(true);
  const [availableWidth, setAvailableWidth] = useState(0);
  const [profile, setProfile] = useState("");
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [profilesLoading, setProfilesLoading] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [loadedFrame, setLoadedFrame] = useState("");
  const [frameError, setFrameError] = useState("");

  const stageRef = useRef<HTMLElement>(null);

  const selected = websiteSections.find(
    item => item.key === section
  )!;

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const measure = () => {
      const style = window.getComputedStyle(stage);
      const padding =
        parseFloat(style.paddingLeft) +
        parseFloat(style.paddingRight);

      setAvailableWidth(
        Math.max(1, stage.clientWidth - padding - 2)
      );
    };

    measure();

    const observer = new ResizeObserver(measure);
    observer.observe(stage);

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (section !== "agents") return;

    const controller = new AbortController();

    setProfilesLoading(true);
    setProfileError("");
    setProfiles([]);

    async function loadProfiles() {
      try {
        const response = await fetch(
          "/api/admin/website/preview/profiles?mode=" + mode,
          {
            cache: "no-store",
            signal: controller.signal,
          }
        );

        if (!response.ok) {
          throw new Error("Unable to load profiles.");
        }

        const result = await response.json();

        const list = Array.isArray(result)
          ? result
          : result.profiles ?? result.agents;

        if (!Array.isArray(list)) {
          throw new Error("Invalid profile response.");
        }

        const valid = list.filter(
          (item: unknown): item is Profile =>
            typeof item === "object" &&
            item !== null &&
            "slug" in item &&
            typeof item.slug === "string" &&
            "name" in item &&
            typeof item.name === "string"
        );

        if (!controller.signal.aborted) {
          setProfiles(valid);
          setProfile(current =>
            valid.some(item => item.slug === current)
              ? current
              : ""
          );
        }
      } catch {
        if (!controller.signal.aborted) {
          setProfileError("Unable to load agent profiles.");
          setProfile("");
        }
      } finally {
        if (!controller.signal.aborted) {
          setProfilesLoading(false);
        }
      }
    }

    loadProfiles();

    return () => controller.abort();
  }, [section, mode, refresh]);

  const scale =
    fit && availableWidth > 0
      ? Math.min(1, availableWidth / device)
      : 1;

  const frameHeight = 900;

  const activeProfile =
    section === "agents" ? profile : "";

  const frameKey =
    `${section}-${mode}-${activeProfile}-${refresh}`;

  const loading = loadedFrame !== frameKey;

  const frameUrl =
    "/bloodline-arena/admin/website/preview/frame" +
    "?section=" + encodeURIComponent(section) +
    "&mode=" + encodeURIComponent(mode) +
    (activeProfile
      ? "&profile=" + encodeURIComponent(activeProfile)
      : "");

  return (
    <main className="wp-shell">
      <header className="wp-header">
        <Link href="/bloodline-arena/admin/website">
          ← Website Management
        </Link>

        <span className="wp-private">PRIVATE PREVIEW</span>

        <h1>Website Preview</h1>

        <p>
          Experience your website before publishing changes.
          Compare saved drafts with current public content.
        </p>
      </header>

      <section className="wp-toolbar">
        <label>
          Website section
          <select
            value={section}
            onChange={event => {
              setProfile("");
              setFrameError("");
              setLoadedFrame("");
              setSection(
                event.target.value as WebsiteSectionKey
              );
            }}
          >
            {websiteSections.map(item => (
              <option key={item.key} value={item.key}>
                {item.title}
              </option>
            ))}
          </select>
        </label>

        {section === "agents" && (
          <label>
            Agent page
            <select
              value={profile}
              disabled={profilesLoading}
              onChange={event => {
                setFrameError("");
                if (profile !== event.target.value) setLoadedFrame("");
                setProfile(event.target.value);
              }}
            >
              <option value="">
                {profilesLoading
                  ? "Loading profiles..."
                  : "Agent directory"}
              </option>

              {profiles.map(item => (
                <option key={item.slug} value={item.slug}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className="wp-control">
          <span>Content version</span>

          <div className="wp-buttons">
            {(["draft", "live"] as const).map(value => (
              <button
                key={value}
                type="button"
                aria-pressed={mode === value}
                onClick={() => {
                  setProfile("");
                  setFrameError("");
                  if (mode !== value || profile) {
                    setLoadedFrame("");
                  }
                  setMode(value);
                }}
              >
                {value === "draft" ? "Draft" : "Live"}
              </button>
            ))}
          </div>
        </div>

        <div className="wp-control">
          <span>Viewport</span>

          <div className="wp-buttons">
            {devices.map(item => (
              <button
                key={item.width}
                type="button"
                aria-pressed={device === item.width}
                onClick={() => setDevice(item.width)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="wp-control">
          <span>Display size</span>

          <div className="wp-buttons">
            <button
              type="button"
              aria-pressed={fit}
              onClick={() => setFit(true)}
            >
              Fit to screen
            </button>

            <button
              type="button"
              aria-pressed={!fit}
              onClick={() => setFit(false)}
            >
              Actual size
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setFrameError("");
            setRefresh(value => value + 1);
          }}
        >
          ↻ Refresh
        </button>
      </section>

      <div className="wp-status">
        <strong>
          {mode === "draft"
            ? "Draft preview"
            : "Live comparison"}
        </strong>

        <span>
          {activeProfile
            ? profiles.find(
                item => item.slug === activeProfile
              )?.name ?? activeProfile
            : selected.title}
        </span>

        <span>{device} × {frameHeight}px</span>

        <span>{Math.round(scale * 100)}% scale</span>

        <span>Publishing remains locked</span>
      </div>

      {profileError && section === "agents" && (
        <div className="wp-error" role="alert">
          {profileError} Use Refresh to try again.
        </div>
      )}

      <section className="wp-stage" ref={stageRef}>
        {loading && !frameError && (
          <div className="wp-loading" role="status">
            Loading private preview…
          </div>
        )}

        {frameError && (
          <div className="wp-error" role="alert">
            {frameError} Use Refresh to try again.
          </div>
        )}

        <div
          className="wp-device-space"
          style={{
            width: device * scale,
            height: frameHeight * scale,
          }}
        >
          <div
            className="wp-viewport"
            style={{
              width: device,
              height: frameHeight,
              transform: `scale(${scale})`,
            }}
          >
            <iframe
              key={frameKey}
              title={`${selected.title} ${mode} preview`}
              src={frameUrl}
              sandbox="allow-same-origin"
              referrerPolicy="no-referrer"
              className="wp-frame"
              onLoad={() => setLoadedFrame(frameKey)}
              onError={() => {
                setLoadedFrame(frameKey);
                setFrameError("Preview could not be loaded.");
              }}
            />
          </div>
        </div>
      </section>

      <p className="wp-help">
        Draft previews show saved changes only.
        Preview links, forms and interactive features are
        intentionally restricted.
        No changes are published from this workspace.
      </p>
    </main>
  );
}
