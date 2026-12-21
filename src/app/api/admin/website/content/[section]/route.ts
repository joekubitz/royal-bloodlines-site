import { getContentDefaults } from "@/app/lib/website/content-defaults";
import {
  NextRequest,
  NextResponse,
} from "next/server";

import {
  getWebsiteAdminContext,
} from "@/app/lib/website/admin";

import {
  isContentSection,
  validateSectionContent,
  type SectionContent,
} from "@/app/lib/website/content";

export const dynamic = "force-dynamic";

type Context = {
  params: Promise<{ section: string }>;
};

function reply(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
    },
  });
}

export async function GET(
  request: NextRequest,
  context: Context
) {
  const auth = await getWebsiteAdminContext();

  if (auth.status !== 200) {
    return reply(
      { error: "Administrator access required." },
      auth.status
    );
  }

  const { section } = await context.params;

  if (!isContentSection(section)) {
    return reply({ error: "Unknown section." }, 404);
  }

  try {
    const [draft, published] = await Promise.all([
      auth.db.from("website_drafts")
        .select("content,revision,updated_at")
        .eq("section_key", section)
        .maybeSingle(),

      auth.db.from("website_published")
        .select("content,version")
        .eq("section_key", section)
        .maybeSingle(),
    ]);

    if (draft.error) throw draft.error;
    if (published.error) throw published.error;

    const existing =
      draft.data?.content ??
      published.data?.content;

    return reply({
      content: existing ?? getContentDefaults(section),
      initialized: Boolean(existing),
      revision: draft.data?.revision ?? 0,
      updatedAt: draft.data?.updated_at ?? null,
      publishedVersion: published.data?.version ?? null,
      publishingEnabled: false,
    });
  } catch (error) {
    console.error("Website content load failed", error);

    return reply({
      error: "Unable to load website content.",
    }, 500);
  }
}

export async function POST(
  request: NextRequest,
  context: Context
) {
  const auth = await getWebsiteAdminContext();

  if (auth.status !== 200) {
    return reply(
      { error: "Administrator access required." },
      auth.status
    );
  }

  const { section } = await context.params;

  if (!isContentSection(section)) {
    return reply({ error: "Unknown section." }, 404);
  }

  if (
    request.headers.get("origin") !==
    request.nextUrl.origin
  ) {
    return reply({ error: "Invalid origin." }, 403);
  }

  if (
    !request.headers.get("content-type")
      ?.includes("application/json")
  ) {
    return reply({
      error: "Invalid content type.",
    }, 415);
  }

  try {
    const raw = await request.text();

    if (Buffer.byteLength(raw) > 524288) {
      return reply({ error: "Draft too large." }, 413);
    }

    const { content, revision } = JSON.parse(raw);

    if (
      !Number.isSafeInteger(revision) ||
      revision < 0
    ) {
      return reply({
        error: "Invalid revision.",
      }, 400);
    }

    const validation = validateSectionContent(
      section,
      content
    );

    if (validation) {
      return reply({ error: validation }, 400);
    }

    const imagePaths = new Set<string>();

    for (const [key, value] of Object.entries(
      content as SectionContent
    )) {
      if (
        key === "logoPath" &&
        typeof value === "string" &&
        value
      ) {
        imagePaths.add(value);
      }

      if (Array.isArray(value)) {
        for (const entry of value) {
          if (entry.imagePath) {
            imagePaths.add(entry.imagePath);
          }
        }
      }
    }

    for (const path of imagePaths) {
      const asset = await auth.db.storage
        .from("website-assets")
        .createSignedUrl(path, 60);

      if (asset.error || !asset.data?.signedUrl) {
        return reply({
          error: "A referenced photograph is unavailable.",
        }, 400);
      }
    }

    const result = await auth.db.rpc(
      "website_save_draft",
      {
        p_section_key: section,
        p_content: content,
        p_expected_revision: revision,
      }
    );

    if (result.error) {
      if (result.error.code === "40001") {
        return reply({
          error: "Another administrator updated this draft. Reload before saving.",
        }, 409);
      }

      if (result.error.code === "42501") {
        return reply({ error: "Access denied." }, 403);
      }

      console.error(
        "Website content save failed",
        result.error
      );

      return reply({
        error: "Unable to save website draft.",
      }, 400);
    }

    return reply(result.data);
  } catch (error) {
    console.error("Website content request failed", error);

    return reply({
      error: "Unable to process content.",
    }, 400);
  }
}
