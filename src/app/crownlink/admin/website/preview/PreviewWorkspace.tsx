"use client";

import { useState } from "react";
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

export default function PreviewWorkspace() {
  const [section, setSection] =
    useState<WebsiteSectionKey>("homepage");
  const [mode, setMode] =
    useState<"draft" | "live">("draft");
  const [device, setDevice] = useState<number>(1440);
  const [refresh, setRefresh] = useState(0);

  const selected = websiteSections.find(
    item => item.key === section
  )!;

  return (
    <main className="wp-shell">
      <header className="wp-header">
        <Link href="/bloodline-arena/admin/website">
          ← Website Management
        </Link>
        <span className="wp-private">PRIVATE PREVIEW</span>
        <h1>Website Preview</h1>
        <p>Review your website before publishing changes.</p>
      </header>

      <section className="wp-toolbar">
        <label>
          Website section
          <select
            value={section}
            onChange={e =>
              setSection(e.target.value as WebsiteSectionKey)
            }
          >
            {websiteSections.map(item => (
              <option key={item.key} value={item.key}>
                {item.title}
              </option>
            ))}
          </select>
        </label>

        <div className="wp-control">
          <span>Content version</span>
          <div className="wp-buttons">
            {(["draft", "live"] as const).map(value => (
              <button
                key={value}
                type="button"
                aria-pressed={mode === value}
                onClick={() => setMode(value)}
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

        <button
          type="button"
          onClick={() => setRefresh(value => value + 1)}
        >
          Refresh
        </button>
      </section>

      <div className="wp-status">
        <strong>
          {mode === "draft" ? "Draft preview" : "Live comparison"}
        </strong>
        <span>{selected.title} · {device}px</span>
        <span>Publishing remains locked</span>
      </div>

      <section className="wp-stage">
        <div
          className="wp-viewport"
          style={{ width: device }}
          key={refresh}
        >
          <iframe
            key={`${section}-${mode}-${refresh}`}
            title={`${selected.title} ${mode} preview`}
            src={
              "/bloodline-arena/admin/website/preview/frame" +
              "?section=" + encodeURIComponent(section) +
              "&mode=" + encodeURIComponent(mode)
            }
            sandbox="allow-same-origin"
            referrerPolicy="no-referrer"
            className="wp-frame"
          />
        </div>
      </section>
    </main>
  );
}
