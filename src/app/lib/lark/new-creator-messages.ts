import "server-only";

import { createHash } from "node:crypto";
import { checkCreatorWebsiteProfile } from "./new-creator-recipients";

type CreatorEvent = {
  id: string;
  creator_id: string;
  event_type: string;
  username: string;
  backstage_manager: string | null;
  event_data: Record<string, unknown>;
};

export async function generateNewCreatorMessage(
  event: CreatorEvent,
  config: Record<string, unknown>
) {
  const username = event.username
    .trim()
    .replace(/^@+/, "");

  if (!/^[a-zA-Z0-9._]+$/.test(username)) {
    return null;
  }

  const data = event.event_data ?? {};

  let title: string;

  switch (event.event_type) {
    case "new_creator":
      if (config.new_creator_notifications !== true) {
        return null;
      }

      const joiningDays = data.days_since_joining;

      if (
        typeof joiningDays !== "number" ||
        !Number.isFinite(joiningDays) ||
        joiningDays < 0 ||
        joiningDays >
          Number(config.maximum_joining_days ?? 14)
      ) {
        return null;
      }

      title = "🎉 New Creator Detected!";
      break;

    case "manager_transfer":
      if (config.manager_transfer_notifications !== true) {
        return null;
      }

      title = "🔄 Creator Added to Your Team";
      break;

    default:
      return null;
  }

  const lines = [
    event.event_type === "new_creator"
      ? "A new creator has been detected on your team."
      : "An existing creator has been assigned to your team.",
    "",
    `👤 Creator: @${username}`,
    `TikTok: https://www.tiktok.com/@${username}`,
  ];

  if (
    typeof data.group_name === "string" &&
    data.group_name.trim()
  ) {
    lines.push(`Team: ${data.group_name}`);
  }

  if (typeof data.days_since_joining === "number") {
    lines.push(
      `Days since joining: ${data.days_since_joining}`
    );
  }

  if (config.include_creator_statistics === true) {
    const statistics: [string, unknown][] = [
      ["💎 Diamonds", data.diamonds],
      ["📅 LIVE Days", data.live_days],
      ["⏱️ LIVE Hours", data.live_hours],
    ];

    for (const [label, value] of statistics) {
      if (
        typeof value === "number" &&
        Number.isFinite(value) &&
        value >= 0
      ) {
        lines.push(
          `${label}: ${value.toLocaleString("en-US", {
            maximumFractionDigits: 2,
          })}`
        );
      }
    }
  }

  if (config.website_registration_status === true) {
    const status =
      await checkCreatorWebsiteProfile(username);

    lines.push("", "🌐 Royals Bloodline Website");

    switch (status) {
      case "matched":
        lines.push("✅ Matching website profile found.");
        break;

      case "not_found":
        lines.push(
          "⚠️ No matching website profile found.",
          "Please encourage this creator to register at:",
          "https://www.royalsbloodline.com"
        );
        break;

      default:
        lines.push(
          "Website profile status could not be verified."
        );
    }
  }

  if (config.include_onboarding_reminder === true) {
    lines.push(
      "",
      "📋 Recommended Next Steps",
      "• Welcome your creator.",
      "• Review agency requirements.",
      "• Confirm their website account.",
      "• Help them establish a LIVE schedule."
    );
  }

  lines.push(
    "",
    "Detected through imported Backstage analytics."
  );

  const message = lines.join("\n");
  const href = "/portal";

  if (
    Buffer.byteLength(title + message + href, "utf8")
    > 12000
  ) {
    throw new Error("Creator notification is too large.");
  }

  const revision = createHash("sha256")
    .update(JSON.stringify([
      event.id,
      event.creator_id,
      event.backstage_manager,
      title,
      message,
      href,
    ]))
    .digest("hex");

  return {
    title,
    message,
    href,
    revision,
  };
}
