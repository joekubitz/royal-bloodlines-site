import "server-only";

import { cache } from "react";
import { getPublishedWebsiteContent } from "./public-content";

export type PublicPeopleSection =
  | "agents"
  | "recruiters"
  | "leadership";

export type PublicProfile = {
  id: string;
  slug: string;
  name: string;
  title: string;
  shortBio: string;
  bio: string;
  image: string;
  imagePath: string;
  joinLink: string;
  visible: boolean;
  sortOrder: number;
};

function safeLink(value: string): boolean {
  if (!value) return true;

  if (/[\s\\]/.test(value)) return false;

  if (/^\/[a-zA-Z0-9][a-zA-Z0-9/_.-]*$/.test(value)) {
    return !value.split("/").includes("..");
  }

  try {
    const url = new URL(value);

    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

function validProfile(
  value: unknown,
  section: PublicPeopleSection
): value is PublicProfile {
  if (!value || typeof value !== "object") return false;

  const p = value as Record<string, unknown>;

  const fields = [
    "id",
    "slug",
    "name",
    "title",
    "shortBio",
    "bio",
    "image",
    "imagePath",
    "joinLink",
  ];

  if (!fields.every((key) => typeof p[key] === "string")) {
    return false;
  }

  const profile = p as PublicProfile;

  if (
    !profile.id.trim() ||
    !profile.name.trim() ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(profile.slug)
  ) {
    return false;
  }

  if (
    typeof profile.visible !== "boolean" ||
    !Number.isSafeInteger(profile.sortOrder) ||
    profile.sortOrder < 0 ||
    profile.sortOrder > 999999
  ) {
    return false;
  }

  if (
    profile.bio.length > 10000 ||
    profile.shortBio.length > 1000 ||
    profile.name.length > 240 ||
    profile.title.length > 240 ||
    profile.image.length > 2000 ||
    profile.joinLink.length > 2000
  ) {
    return false;
  }

  if (
    !safeLink(profile.image) ||
    !safeLink(profile.joinLink)
  ) {
    return false;
  }

  if (
    profile.imagePath &&
    !new RegExp(
      "^" + section +
      "/[a-zA-Z0-9_-]+\\.(jpg|jpeg|png|webp)$"
    ).test(profile.imagePath)
  ) {
    return false;
  }

  return true;
}

export const getPublishedPeople = cache(
  async (
    section: PublicPeopleSection
  ): Promise<PublicProfile[] | null> => {
    const content =
      await getPublishedWebsiteContent(section);

    if (content === null) return null;

    if (!content || typeof content !== "object") {
      throw new Error("Invalid published people content.");
    }

    const profiles = (
      content as Record<string, unknown>
    ).profiles;

    if (
      !Array.isArray(profiles) ||
      profiles.length > 200 ||
      !profiles.every((p) => validProfile(p, section))
    ) {
      throw new Error("Invalid published people content.");
    }

    if (
      section === "leadership" &&
      profiles.length !== 1
    ) {
      throw new Error("Invalid published people content.");
    }

    const ids = new Set<string>();
    const slugs = new Set<string>();

    for (const profile of profiles) {
      if (
        ids.has(profile.id) ||
        slugs.has(profile.slug)
      ) {
        throw new Error("Invalid published people content.");
      }

      ids.add(profile.id);
      slugs.add(profile.slug);
    }

    return [...profiles]
      .filter((profile) => profile.visible)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }
);

export async function getPublishedAgent(
  slug: string
): Promise<{
  managed: boolean;
  profile: PublicProfile | null;
}> {
  const profiles = await getPublishedPeople("agents");

  if (profiles === null) {
    return {
      managed: false,
      profile: null,
    };
  }

  return {
    managed: true,
    profile:
      profiles.find((p) => p.slug === slug) ?? null,
  };
}

export function publicProfileImage(
  profile: PublicProfile
): string {
  if (profile.imagePath) {
    return "/api/website/assets?path=" +
      encodeURIComponent(profile.imagePath);
  }

  return profile.image;
}
