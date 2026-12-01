import "server-only";

import { createAdminClient } from "@/app/supabase/admin";
import { loadMonitoringAgents } from "./monitoring-data";

export async function loadNewCreatorRecipients(
  manager: string
) {
  const normalized = manager.trim();

  if (!normalized) return [];

  const agents = await loadMonitoringAgents();

  const matching = agents.filter(
    agent => agent.manager === normalized
  );

  return Array.from(
    new Map(
      matching.map(agent => [agent.userId, agent])
    ).values()
  );
}

export async function checkCreatorWebsiteProfile(
  username: string
): Promise<"matched" | "not_found" | "ambiguous" | "unknown"> {
  const db = createAdminClient();

  const normalized = username
    .trim()
    .replace(/^@+/, "")
    .toLowerCase();

  if (
    !normalized ||
    !/^[a-z0-9._]+$/.test(normalized)
  ) {
    return "unknown";
  }

  const escaped = normalized
    .replace(/_/g, "\\_");

  const { data, error } = await db
    .from("crownlink_profiles")
    .select("user_id, tiktok_username")
    .or(
      `tiktok_username.ilike.${escaped},` +
      `tiktok_username.ilike.@${escaped}`
    )
    .limit(20);

  if (error) throw error;

  const matches = new Set(
    (data ?? [])
      .filter(profile =>
        profile.tiktok_username
          ?.trim()
          .replace(/^@+/, "")
          .toLowerCase() === normalized
      )
      .map(profile => profile.user_id)
  );

  if (matches.size > 1) return "ambiguous";
  if (matches.size === 1) return "matched";

  return "not_found";
}
