import { NextRequest, NextResponse } from "next/server";
import { getWebsiteAdminContext } from "@/app/lib/website/admin";
import { websiteSections } from "@/app/lib/website/sections";
import { validateHomepage } from "@/app/lib/website/homepage";
import {
  isPeopleSection,
  validatePeople,
} from "@/app/lib/website/people";
import {
  isContentSection,
  validateSectionContent,
} from "@/app/lib/website/content";

export const dynamic = "force-dynamic";

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store, max-age=0",
      "X-Robots-Tag": "noindex, nofollow, noarchive",
      "X-Content-Type-Options": "nosniff",
      "Vary": "Cookie",
    },
  });
}

function validate(section: string, content: unknown) {
  try {
    if (section === "homepage") {
      validateHomepage(content);
      return null;
    }

    if (isPeopleSection(section)) {
      return validatePeople(section, content);
    }

    if (isContentSection(section)) {
      return validateSectionContent(section, content);
    }

    return "Unsupported section.";
  } catch {
    return "Invalid preview content.";
  }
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
  const mode = request.nextUrl.searchParams.get("mode") ?? "draft";

  if (
    !section ||
    !websiteSections.some(item => item.key === section) ||
    !["draft", "live"].includes(mode)
  ) {
    return reply({ error: "Invalid preview request." }, 400);
  }

  try {
    const { db } = context;

    if (mode === "draft") {
      const draft = await db
        .from("website_drafts")
        .select("content,revision,updated_at")
        .eq("section_key", section)
        .maybeSingle();

      if (draft.error) {
        return reply({ error: "Unable to load draft." }, 503);
      }

      if (draft.data) {
        const error = validate(section, draft.data.content);

        if (error) {
          return reply({ error }, 422);
        }

        return reply({
          section,
          mode,
          source: "draft",
          revision: draft.data.revision,
          updatedAt: draft.data.updated_at,
          content: draft.data.content,
        });
      }
    }

    const published = await db
      .from("website_published")
      .select("content,version,published_at")
      .eq("section_key", section)
      .maybeSingle();

    if (published.error) {
      return reply(
        { error: "Unable to load published content." },
        503
      );
    }

    if (published.data) {
      const error = validate(section, published.data.content);

      if (error) {
        return reply({ error }, 422);
      }

      return reply({
        section,
        mode,
        source: "published",
        version: published.data.version,
        publishedAt: published.data.published_at,
        content: published.data.content,
      });
    }

    return reply({
      section,
      mode,
      source: "public-default",
      content: null,
    });

  } catch {
    return reply({ error: "Preview unavailable." }, 503);
  }
}
