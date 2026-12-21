export const peopleSections = [
  "agents",
  "recruiters",
  "leadership",
] as const;

export type PeopleSection =
  typeof peopleSections[number];

export function isPeopleSection(
  value: string
): value is PeopleSection {
  return peopleSections.includes(
    value as PeopleSection
  );
}

export type PersonProfile = {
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

export type PeopleContent = {
  profiles: PersonProfile[];
};

export function makeProfile(
  values: Partial<PersonProfile> = {}
): PersonProfile {
  return {
    id: "",
    slug: "",
    name: "",
    title: "",
    shortBio: "",
    bio: "",
    image: "",
    imagePath: "",
    joinLink: "",
    visible: true,
    sortOrder: 0,
    ...values,
  };
}

export function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export const peopleTitles: Record<
  PeopleSection,
  string
> = {
  agents: "Agent Directory",
  recruiters: "Recruiters",
  leadership: "Leadership",
};

export function safeLink(value: string) {
  if (!value) return true;

  if (/^\/[a-zA-Z0-9][a-zA-Z0-9/_-]*$/.test(value)) {
    return true;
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

export function safeImage(value: string) {
  if (!value) return true;

  if (/^\/[a-zA-Z0-9][a-zA-Z0-9/_.-]*$/.test(value)) {
    return !value.includes("..");
  }

  return safeLink(value);
}

export function validatePeople(
  section: PeopleSection,
  content: unknown
): string | null {
  if (
    !content ||
    typeof content !== "object" ||
    Array.isArray(content)
  ) {
    return "Invalid content.";
  }

  const data = content as PeopleContent;

  if (!Array.isArray(data.profiles)) {
    return "Profiles are required.";
  }

  if (data.profiles.length > 200) {
    return "Too many profiles.";
  }

  if (
    section === "leadership" &&
    data.profiles.length !== 1
  ) {
    return "Leadership requires one profile.";
  }

  const ids = new Set<string>();
  const slugs = new Set<string>();

  for (const p of data.profiles) {
    if (!p || typeof p !== "object") {
      return "Invalid profile.";
    }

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
    ] as const;

    for (const key of fields) {
      if (typeof p[key] !== "string") {
        return "Invalid field: " + key;
      }

      const limit =
        key === "bio" ? 10000 :
        key === "shortBio" ? 1000 :
        ["image", "imagePath", "joinLink"]
          .includes(key) ? 2000 : 240;

      if (p[key].length > limit) {
        return "Field too long: " + key;
      }
    }

    if (!p.name.trim() || !p.id.trim()) {
      return "Every profile needs a name and ID.";
    }

    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.slug)) {
      return "Invalid profile URL for " + p.name;
    }

    if (ids.has(p.id) || slugs.has(p.slug)) {
      return "Duplicate profile ID or URL.";
    }

    ids.add(p.id);
    slugs.add(p.slug);

    if (!safeLink(p.joinLink)) {
      return "Invalid recruitment link for " + p.name;
    }

    if (!safeImage(p.image)) {
      return "Invalid photograph URL for " + p.name;
    }

    if (
      p.imagePath &&
      !new RegExp(
        "^" + section +
        "/[a-zA-Z0-9_-]+\\.(jpg|jpeg|png|webp)$"
      ).test(p.imagePath)
    ) {
      return "Invalid private photograph path.";
    }

    if (
      typeof p.visible !== "boolean" ||
      !Number.isInteger(p.sortOrder) ||
      p.sortOrder < 0 ||
      p.sortOrder > 999999
    ) {
      return "Invalid visibility or display order.";
    }
  }

  return null;
}
