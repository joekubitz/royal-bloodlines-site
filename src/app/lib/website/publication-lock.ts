import "server-only";

export function applicationPublishingEnabled() {
  return process.env.WEBSITE_PUBLISHING_ENABLED === "true";
}
