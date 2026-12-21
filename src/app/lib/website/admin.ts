import "server-only";

import { createClient } from "@/app/supabase/server";
import { websiteSections } from "./sections";

export async function getWebsiteAdminContext() {
  const db = await createClient();

  const {
    data: { user },
    error: authError,
  } = await db.auth.getUser();

  if (authError || !user) {
    return { status: 401 as const };
  }

  const { data: allowed, error } =
    await db.rpc("website_is_admin");

  if (error) {
    console.error("Website authorization failed:", error.code);
    return { status: 503 as const };
  }

  if (allowed !== true) {
    return { status: 403 as const };
  }

  return {
    status: 200 as const,
    db,
    user,
  };
}

export async function getWebsiteOverview(
  db: Awaited<ReturnType<typeof createClient>>
) {
  const [drafts, published, versions, activity] =
    await Promise.all([
      db.from("website_drafts")
        .select("section_key, content, revision, updated_at"),

      db.from("website_published")
        .select("section_key, content, version, published_at"),

      db.from("website_versions")
        .select("id", { count: "exact", head: true }),

      db.from("website_audit_log")
        .select("id, section_key, action, created_at")
        .order("created_at", { ascending: false })
        .limit(10),
    ]);

  for (const result of [
    drafts, published, versions, activity
  ]) {
    if (result.error) throw result.error;
  }

  function canonical(value: unknown): string {
    if (Array.isArray(value)) {
      return "[" + value.map(canonical).join(",") + "]";
    }

    if (value && typeof value === "object") {
      const obj = value as Record<string, unknown>;

      return "{" + Object.keys(obj).sort().map(
        key => JSON.stringify(key) + ":" + canonical(obj[key])
      ).join(",") + "}";
    }

    return JSON.stringify(value) ?? "null";
  }

  const sections = websiteSections.map(section => {
    const draft = drafts.data?.find(
      row => row.section_key === section.key
    );

    const live = published.data?.find(
      row => row.section_key === section.key
    );

    const hasChanges = Boolean(
      draft && (
        !live ||
        canonical(draft.content) !== canonical(live.content)
      )
    );

    return {
      ...section,
      hasDraft: Boolean(draft),
      hasPublished: Boolean(live),
      hasChanges,
      revision: draft?.revision ?? null,
      version: live?.version ?? null,
      updatedAt: draft?.updated_at ?? null,
      publishedAt: live?.published_at ?? null,
    };
  });

  return {
    metrics: {
      sections: sections.length,
      drafts: sections.filter(s => s.hasChanges).length,
      published: sections.filter(s => s.hasPublished).length,
      versions: versions.count ?? 0,
    },
    sections,
    activity: activity.data ?? [],
  };
}
