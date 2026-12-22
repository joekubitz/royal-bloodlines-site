import "server-only";

import { cache } from "react";
import { getPublishedWebsiteContent } from "./public-content";
import {
  validateSectionContent,
  type ContentSection,
  type SectionContent,
  type ContentEntry,
} from "./content";

export const getPublishedSection = cache(
  async (
    section: ContentSection
  ): Promise<SectionContent | null> => {
    const content = await getPublishedWebsiteContent(section);

    if (content === null) return null;

    if (validateSectionContent(section, content)) {
      throw new Error("Invalid published website section.");
    }

    const validated = content as SectionContent;

    const sanitized: SectionContent = {};

    for (const [key, value] of Object.entries(validated)) {
      sanitized[key] = Array.isArray(value)
        ? value.filter(entry => entry.visible === true)
        : value;
    }

    return sanitized;
  }
);

export function sectionText(
  content: SectionContent | null,
  key: string,
  fallback = ""
): string {
  const value = content?.[key];
  return typeof value === "string" ? value : fallback;
}

export function sectionEntries(
  content: SectionContent | null,
  key: string
): ContentEntry[] {
  const value = content?.[key];

  return Array.isArray(value)
    ? value.filter(entry => entry.visible)
    : [];
}

export function sectionImage(path: string): string {
  return path
    ? "/api/website/assets?path=" + encodeURIComponent(path)
    : "";
}
