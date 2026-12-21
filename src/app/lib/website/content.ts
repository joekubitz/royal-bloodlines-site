export const contentSections = [
  "hall-of-fame",
  "technology",
  "requirements",
  "recruitment",
  "application",
  "branding",
] as const;

export type ContentSection =
  typeof contentSections[number];

export type ContentField = {
  key: string;
  label: string;
  type: "text" | "textarea" | "boolean" | "list" | "image";
};

export type ContentEntry = {
  id: string;
  title: string;
  description: string;
  imagePath: string;
  link: string;
  visible: boolean;
};

export type ContentValue =
  string | boolean | ContentEntry[];

export type SectionContent =
  Record<string, ContentValue>;

export function isContentSection(
  value: string
): value is ContentSection {
  return contentSections.includes(
    value as ContentSection
  );
}

const text = (
  key: string,
  label: string
): ContentField => ({
  key,
  label,
  type: "text",
});

const textarea = (
  key: string,
  label: string
): ContentField => ({
  key,
  label,
  type: "textarea",
});

const list = (
  key: string,
  label: string
): ContentField => ({
  key,
  label,
  type: "list",
});

const toggle = (
  key: string,
  label: string
): ContentField => ({
  key,
  label,
  type: "boolean",
});

const heroFields = [
  text("eyebrow", "Section label"),
  text("headline", "Headline"),
  textarea("description", "Description"),
];

export const contentDefinitions: Record<
  ContentSection,
  {
    title: string;
    description: string;
    fields: ContentField[];
  }
> = {
  "hall-of-fame": {
    title: "Hall of Fame",
    description:
      "Manage creator recognition and achievements.",
    fields: [
      ...heroFields,
      toggle("enabled", "Display section"),
      list("achievements", "Creator achievements"),
    ],
  },

  technology: {
    title: "Technology",
    description:
      "Manage public product and platform information.",
    fields: [
      ...heroFields,
      toggle("enabled", "Display section"),
      list("products", "Technology products"),
    ],
  },

  requirements: {
    title: "Requirements",
    description:
      "Manage public explanations without changing operational rules.",
    fields: [
      ...heroFields,
      list("requirements", "Public requirements"),
      list("expectations", "Creator expectations"),
      list("faq", "Frequently asked questions"),
      text("ctaText", "Call to action"),
    ],
  },

  recruitment: {
    title: "Recruitment",
    description:
      "Manage creator recruitment and onboarding content.",
    fields: [
      ...heroFields,
      list("benefits", "Creator benefits"),
      list("steps", "Joining instructions"),
      list("faq", "Frequently asked questions"),
      text("ctaText", "Call to action"),
    ],
  },

  application: {
    title: "Agent Application",
    description:
      "Manage application messaging without changing application processing.",
    fields: [
      ...heroFields,
      list("instructions", "Application instructions"),
      list("expectations", "Agent expectations"),
      textarea("successMessage", "Submission confirmation"),
    ],
  },

  branding: {
    title: "Branding",
    description:
      "Manage public brand identity and communication.",
    fields: [
      text("brandName", "Brand name"),
      text("tagline", "Brand tagline"),
      textarea("description", "Brand description"),
      {
        key: "logoPath",
        label: "Brand logo",
        type: "image",
      },
      textarea("footerText", "Footer content"),
      list("socialLinks", "Social media links"),
      toggle("announcementEnabled", "Enable announcement"),
      textarea("announcementText", "Announcement message"),
    ],
  },
};

export function emptyContent(
  section: ContentSection
): SectionContent {
  return Object.fromEntries(
    contentDefinitions[section].fields.map(field => [
      field.key,
      field.type === "list"
        ? []
        : field.type === "boolean"
          ? field.key === "enabled"
          : "",
    ])
  );
}

export function validContentLink(value: string) {
  if (!value) return true;

  if (/[\s\\]/.test(value)) return false;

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

export function validImagePath(
  section: ContentSection,
  value: string
) {
  if (!value) return true;

  if (
    !["hall-of-fame", "technology", "branding"]
      .includes(section)
  ) {
    return false;
  }

  return new RegExp(
    "^" + section +
    "/[a-zA-Z0-9_-]+\\.(jpg|jpeg|png|webp)$"
  ).test(value);
}

export function validateSectionContent(
  section: ContentSection,
  input: unknown
): string | null {
  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input)
  ) {
    return "Invalid content.";
  }

  const content = input as SectionContent;
  const fields = contentDefinitions[section].fields;

  const allowed = new Set(
    fields.map(field => field.key)
  );

  for (const key of Object.keys(content)) {
    if (!allowed.has(key)) {
      return "Unsupported field: " + key;
    }
  }

  for (const field of fields) {
    const value = content[field.key];

    if (field.type === "boolean") {
      if (typeof value !== "boolean") {
        return "Invalid setting: " + field.label;
      }

      continue;
    }

    if (field.type === "list") {
      if (!Array.isArray(value) || value.length > 200) {
        return "Invalid list: " + field.label;
      }

      const ids = new Set<string>();

      for (const entry of value) {
        if (
          !entry ||
          typeof entry !== "object" ||
          Array.isArray(entry)
        ) {
          return "Invalid list entry.";
        }

        const allowedEntry = [
          "id",
          "title",
          "description",
          "imagePath",
          "link",
          "visible",
        ];

        if (
          Object.keys(entry).some(
            key => !allowedEntry.includes(key)
          )
        ) {
          return "Unsupported list entry field.";
        }

        if (
          typeof entry.id !== "string" ||
          !entry.id.trim() ||
          entry.id.length > 240 ||
          ids.has(entry.id)
        ) {
          return "Invalid or duplicate entry ID.";
        }

        ids.add(entry.id);

        if (
          typeof entry.title !== "string" ||
          !entry.title.trim() ||
          entry.title.length > 240
        ) {
          return "Every entry needs a valid title.";
        }

        if (
          typeof entry.description !== "string" ||
          entry.description.length > 10000
        ) {
          return "Invalid entry description.";
        }

        if (
          typeof entry.link !== "string" ||
          entry.link.length > 2000 ||
          !validContentLink(entry.link)
        ) {
          return "Invalid link for " + entry.title;
        }

        if (
          typeof entry.imagePath !== "string" ||
          !validImagePath(section, entry.imagePath)
        ) {
          return "Invalid image for " + entry.title;
        }

        if (typeof entry.visible !== "boolean") {
          return "Invalid visibility setting.";
        }
      }

      continue;
    }

    if (typeof value !== "string") {
      return "Invalid field: " + field.label;
    }

    const maxLength =
      field.type === "textarea" ? 10000 :
      field.type === "image" ? 2000 : 240;

    if (value.length > maxLength) {
      return "Field too long: " + field.label;
    }

    if (
      field.type === "image" &&
      !validImagePath(section, value)
    ) {
      return "Invalid image reference.";
    }
  }

  if (
    section === "branding" &&
    content.announcementEnabled === true &&
    !String(content.announcementText).trim()
  ) {
    return "Enter an announcement before enabling it.";
  }

  return null;
}
