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
      publishingEnabled: false,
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
