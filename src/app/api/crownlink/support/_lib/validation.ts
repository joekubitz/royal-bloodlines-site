export const SUPPORT_CATEGORIES = [
  "Account / Login",
  "Battle Issue",
  "Event Issue",
  "Matchmaking Issue",
  "Discord Notification",
  "Profile Issue",
  "Website Bug",
  "App Bug",
  "Other",
] as const;

export const SUPPORT_STATUSES = [
  "open",
  "in_progress",
  "resolved",
] as const;

export const SUPPORT_PRIORITIES = [
  "low",
  "normal",
  "high",
  "urgent",
] as const;

export function isUUID(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export function cleanText(
  value: unknown,
  maxLength: number
): string | null {
  if (typeof value !== "string") return null;

  const cleaned = value.trim();

  if (!cleaned || cleaned.length > maxLength) {
    return null;
  }

  if (/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(cleaned)) {
    return null;
  }

  return cleaned;
}
