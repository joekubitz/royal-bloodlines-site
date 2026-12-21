import {
  isRecord,
  type WebsiteRecord,
} from "./comparison";

export type ReadinessIssue = {
  severity: "error" | "warning";
  message: string;
};

export function reviewPublication(
  section: string,
  content: unknown
): ReadinessIssue[] {
  const issues: ReadinessIssue[] = [];

  function error(message: string) {
    issues.push({ severity: "error", message });
  }

  function warning(message: string) {
    issues.push({ severity: "warning", message });
  }

  if (!isRecord(content)) {
    error("A valid saved draft is required.");
    return issues;
  }

  function reviewLink(value: unknown, field: string) {
    if (value === "" || value === undefined) return;

    if (typeof value !== "string") {
      error(`${field} must be a valid link.`);
      return;
    }

    if (
      value.startsWith("/") &&
      !value.startsWith("//") &&
      !/[\\\s]/.test(value)
    ) {
      return;
    }

    try {
      const url = new URL(value);

      if (
        url.protocol !== "https:" ||
        url.username ||
        url.password ||
        /[\\\s]/.test(value)
      ) {
        throw new Error("Invalid link");
      }
    } catch {
      error(`${field} must use HTTPS or an internal website path.`);
    }
  }

  function reviewList(
    list: unknown[],
    field: string
  ) {
    const ids = new Set<string>();
    const slugs = new Set<string>();

    if (list.length > 200) {
      error(`${field} exceeds the maximum of 200 entries.`);
    }

    list.forEach((item, index) => {
      const prefix = `${field}, entry ${index + 1}`;

      if (!isRecord(item)) {
        error(`${prefix} is invalid.`);
        return;
      }

      const title = item.name ?? item.title;

      if (
        typeof title !== "string" ||
        !title.trim()
      ) {
        error(`${prefix} needs a name or title.`);
      }

      if (
        typeof item.id !== "string" ||
        !item.id.trim()
      ) {
        error(`${prefix} is missing its identifier.`);
      } else {
        if (ids.has(item.id)) {
          error(`${prefix} has a duplicate identifier.`);
        }

        ids.add(item.id);
      }

      if (typeof item.visible !== "boolean") {
        error(`${prefix} has an invalid visibility setting.`);
      }

      if ("slug" in item) {
        if (
          typeof item.slug !== "string" ||
          !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.slug)
        ) {
          error(`${prefix} has an invalid profile URL.`);
        } else {
          if (slugs.has(item.slug)) {
            error(`${prefix} has a duplicate profile URL.`);
          }

          slugs.add(item.slug);
        }
      }

      reviewLink(item.link, `${prefix} link`);
      reviewLink(item.joinLink, `${prefix} invitation`);

      if (
        item.visible === true &&
        "bio" in item &&
        (
          typeof item.bio !== "string" ||
          !item.bio.trim()
        )
      ) {
        warning(`${prefix} has no full biography.`);
      }

      if (
        item.visible === true &&
        "image" in item &&
        !item.image &&
        !item.imagePath
      ) {
        warning(`${prefix} has no profile photo.`);
      }
    });
  }

  Object.entries(content).forEach(([key, value]) => {
    if (Array.isArray(value)) {
      reviewList(value, key);
    }

    if (
      typeof value === "string" &&
      /(?:Link|Url|URL)$/.test(key)
    ) {
      reviewLink(value, key);
    }
  });

  if (section === "homepage") {
    for (const key of [
      "heroHeadline",
      "heroAccent",
      "heroDescription",
    ]) {
      if (
        typeof content[key] !== "string" ||
        !String(content[key]).trim()
      ) {
        error(`Homepage ${key} cannot be empty.`);
      }
    }

    if (content.heroAccent === "Your Legacy.") {
      warning(
        'The homepage still contains the earlier test headline "Your Legacy."'
      );
    }
  }

  if (
    ["agents", "recruiters", "leadership"].includes(section)
  ) {
    if (!Array.isArray(content.profiles)) {
      error("The profile list is missing.");
    } else {
      const visible = content.profiles.filter(
        item => isRecord(item) && item.visible === true
      );

      if (visible.length === 0) {
        error("At least one visible profile is required.");
      }

      if (
        section === "leadership" &&
        content.profiles.length !== 1
      ) {
        error("Leadership must contain exactly one founder profile.");
      }
    }
  }

  if (
    section === "hall-of-fame" &&
    content.enabled === true &&
    Array.isArray(content.achievements) &&
    content.achievements.length === 0
  ) {
    warning("The Hall of Fame has no achievements.");
  }

  if (
    content.announcementEnabled === true &&
    (
      typeof content.announcementText !== "string" ||
      !content.announcementText.trim()
    )
  ) {
    error("The enabled announcement requires a message.");
  }

  if (
    section === "requirements" ||
    section === "application"
  ) {
    warning(
      "Content changes must remain consistent with operational eligibility and application rules."
    );
  }

  return issues;
}
