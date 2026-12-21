import { validateHomepage } from "./homepage";
import { isPeopleSection, validatePeople } from "./people";
import {
  isContentSection,
  validateSectionContent,
} from "./content";
import { reviewPublication } from "./readiness";

export function validatePublication(
  section: string,
  content: unknown
): string | null {
  try {
    let error: string | null = null;

    if (section === "homepage") {
      validateHomepage(content);
    } else if (isPeopleSection(section)) {
      error = validatePeople(section, content);
    } else if (isContentSection(section)) {
      error = validateSectionContent(section, content);
    } else {
      return "Unsupported website section.";
    }

    if (error) return error;

    const blockingIssue = reviewPublication(
      section,
      content
    ).find(issue => issue.severity === "error");

    return blockingIssue?.message ?? null;
  } catch (error) {
    return error instanceof Error
      ? error.message
      : "Invalid publication content.";
  }
}
