"use client";

import { useEffect, useState } from "react";
import {
  validateSectionContent,
  type SectionContent,
  type ContentEntry,
} from "@/app/lib/website/content";

type Section = "branding" | "application";

export function usePublishedContent(
  section: Section,
  enabled = true
) {
  const [content, setContent] =
    useState<SectionContent | null>(null);

  useEffect(() => {
    if (!enabled) {
      setContent(null);
      return;
    }

    const controller = new AbortController();

    async function load() {
      try {
        const response = await fetch(
          `/api/website/content/${section}`,
          {
            cache: "no-store",
            signal: controller.signal,
          }
        );

        if (!response.ok) return;

        const result = await response.json();

        if (
          !controller.signal.aborted &&
          result.content &&
          !validateSectionContent(section, result.content)
        ) {
          setContent(result.content);
        }
      } catch {
        // Preserve the existing public design on failure.
      }
    }

    load();

    return () => controller.abort();
  }, [section, enabled]);

  return enabled ? content : null;
}

export function contentText(
  content: SectionContent | null,
  key: string,
  fallback = ""
) {
  const value = content?.[key];

  return typeof value === "string" ? value : fallback;
}

export function contentEntries(
  content: SectionContent | null,
  key: string
): ContentEntry[] {
  const value = content?.[key];

  return Array.isArray(value)
    ? value.filter(entry => entry.visible)
    : [];
}

export function contentImage(path: string) {
  return path
    ? "/api/website/assets?path=" + encodeURIComponent(path)
    : "";
}
