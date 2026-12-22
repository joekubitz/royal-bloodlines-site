import { validatePublication } from "@/app/lib/website/publication-validation";
import { applicationPublishingEnabled } from "@/app/lib/website/publication-lock";
import { createWebsitePublishingClient } from "@/app/lib/website/publishing-server";
import { isPeopleSection } from "@/app/lib/website/people";
import { loadPeopleDefaults } from "@/app/lib/website/people-server";

import { homepageDefaults } from "@/app/lib/website/homepage";
import { isContentSection } from "@/app/lib/website/content";
import { getContentDefaults } from "@/app/lib/website/content-defaults";
import { reviewPublication } from "@/app/lib/website/readiness";
import { NextRequest, NextResponse } from "next/server";
import { getWebsiteAdminContext } from "@/app/lib/website/admin";
import { websiteSections } from "@/app/lib/website/sections";

export const dynamic = "force-dynamic";

function reply(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store, max-age=0",
    },
  });
}

export async function GET(request: NextRequest) {
  const context = await getWebsiteAdminContext();

  if (context.status !== 200) {
    return reply(
      { error: "Administrator access required." },
      context.status
    );
  }

  const section = request.nextUrl.searchParams.get("section");

  if (!websiteSections.some((item) => item.key === section)) {
    return reply({ error: "Invalid website section." }, 400);
  }

  const db = context.db;

  try {
    const [settings, draft, published, versions] =
      await Promise.all([
        db
          .from("website_settings")
          .select("publishing_enabled")
          .eq("id", 1)
          .single(),

        db
          .from("website_drafts")
          .select("content,revision,updated_at,updated_by")
          .eq("section_key", section)
          .maybeSingle(),

        db
          .from("website_published")
          .select("content,version,published_at")
          .eq("section_key", section)
          .maybeSingle(),

        db
          .from("website_versions")
          .select(
            "version,content,change_summary,action," +
            "restored_from_version,published_by,published_at"
          )
          .eq("section_key", section)
          .order("version", { ascending: false })
          .limit(50),
      ]);

    if (
      settings.error ||
      draft.error ||
      published.error ||
      versions.error
    ) {
      return reply(
        { error: "Unable to load publishing information." },
        500
      );
    }

    const starterContent =
      section === "homepage"
        ? homepageDefaults
        : section && isContentSection(section)
          ? getContentDefaults(section)
          : section && isPeopleSection(section)
            ? await loadPeopleDefaults(context.db, section)
                .catch(() => null)
            : null;

    const readiness = reviewPublication(
      section ?? "",
      draft.data?.content
    );

    return reply({
      section,
      starterContent,
      readiness,
      databasePublishingEnabled:
        settings.data.publishing_enabled === true,
      publishingEnabled:
        applicationPublishingEnabled() &&
        settings.data.publishing_enabled === true,
      draft: draft.data,
      published: published.data,
      versions: versions.data ?? [],
    });
  } catch {
    return reply(
      { error: "Unable to load publishing information." },
      500
    );
  }
}


export async function POST(request: Request) {
  const context = await getWebsiteAdminContext();

  if (context.status !== 200) {
    return Response.json(
      { error: "Administrator access required." },
      {
        status: context.status,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }

  const { db } = context;

  function respond(body: object, status = 200) {
    return Response.json(body, {
      status,
      headers: { "Cache-Control": "no-store" },
    });
  }

  if (
    request.headers.get("origin") !==
    new URL(request.url).origin
  ) {
    return respond({ error: "Invalid request origin." }, 403);
  }

  if (
    !request.headers.get("content-type")
      ?.toLowerCase().startsWith("application/json")
  ) {
    return respond({ error: "JSON content required." }, 415);
  }

  if (!applicationPublishingEnabled()) {
    return respond(
      { error: "Application publishing lock is active." },
      423
    );
  }

  try {
    const raw = await request.text();

    if (new TextEncoder().encode(raw).length > 8192) {
      return respond({ error: "Request too large." }, 413);
    }

    let body;

    try {
      body = JSON.parse(raw);
    } catch {
      return respond({ error: "Invalid JSON request." }, 400);
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return respond({ error: "Invalid request." }, 400);
    }

    const allowedFields = new Set([
      "action",
      "section",
      "expectedRevision",
      "expectedVersion",
      "restoreVersion",
      "notes",
      "confirmed",
    ]);

    if (
      Object.keys(body).some(
        key => !allowedFields.has(key)
      )
    ) {
      return respond(
        { error: "Unsupported publication field." },
        400
      );
    }

    const {
      action,
      section,
      expectedRevision,
      expectedVersion,
      restoreVersion,
      notes,
      confirmed,
    } = body;

    if (
      !websiteSections.some(item => item.key === section) ||
      !["publish", "restore"].includes(action) ||
      confirmed !== true ||
      !Number.isSafeInteger(expectedVersion) ||
      expectedVersion < 0 ||
      typeof notes !== "string" ||
      notes.length > 1000
    ) {
      return respond(
        { error: "Invalid publication request." },
        400
      );
    }

    const settings = await db
      .from("website_settings")
      .select("publishing_enabled")
      .eq("id", 1)
      .single();

    if (settings.error) {
      return respond(
        { error: "Unable to verify publishing settings." },
        503
      );
    }

    if (settings.data.publishing_enabled !== true) {
      return respond(
        { error: "Database publishing lock is active." },
        423
      );
    }

    let result;

    if (action === "publish") {
      if (
        !Number.isSafeInteger(expectedRevision) ||
        expectedRevision < 1
      ) {
        return respond(
          { error: "Invalid draft revision." },
          400
        );
      }

      const draft = await db
        .from("website_drafts")
        .select("content,revision")
        .eq("section_key", section)
        .maybeSingle();

      if (draft.error) {
        return respond({ error: "Unable to load draft." }, 503);
      }

      if (
        !draft.data ||
        draft.data.revision !== expectedRevision
      ) {
        return respond(
          { error: "Draft changed. Refresh and review again." },
          409
        );
      }

      const validation = validatePublication(
        section,
        draft.data.content
      );

      if (validation) {
        return respond({ error: validation }, 422);
      }

      result = await createWebsitePublishingClient().rpc(
        "website_publish_draft", {
        p_actor: context.user.id,
        p_section_key: section,
        p_expected_revision: expectedRevision,
        p_expected_version: expectedVersion,
        p_change_summary: notes.trim() || null,
      });

    } else {
      if (
        !Number.isSafeInteger(restoreVersion) ||
        restoreVersion < 1 ||
        restoreVersion === expectedVersion
      ) {
        return respond(
          { error: "Invalid restoration version." },
          400
        );
      }

      const historical = await db
        .from("website_versions")
        .select("content")
        .eq("section_key", section)
        .eq("version", restoreVersion)
        .maybeSingle();

      if (historical.error) {
        return respond(
          { error: "Unable to load historical version." },
          503
        );
      }

      if (!historical.data) {
        return respond(
          { error: "Historical version not found." },
          404
        );
      }

      const validation = validatePublication(
        section,
        historical.data.content
      );

      if (validation) {
        return respond({ error: validation }, 422);
      }

      result = await createWebsitePublishingClient().rpc(
        "website_restore_version", {
        p_actor: context.user.id,
        p_section_key: section,
        p_restore_version: restoreVersion,
        p_expected_version: expectedVersion,
        p_change_summary: notes.trim() || null,
      });
    }

    if (result.error) {
      const code = result.error.code;

      if (code === "40001" || code === "23505") {
        return respond(
          { error: "Content changed. Refresh and review again." },
          409
        );
      }

      if (code === "42501") {
        return respond(
          { error: "Publication is not authorized or is locked." },
          403
        );
      }

      if (code === "22023") {
        return respond(
          { error: "Database publication validation failed." },
          422
        );
      }

      return respond(
        { error: "Publication could not be completed. Refresh before retrying." },
        500
      );
    }

    return respond({
      success: true,
      result: result.data,
    });

  } catch {
    return respond(
      { error: "Unable to confirm publication. Refresh before retrying." },
      500
    );
  }
}
