import { NextRequest, NextResponse } from "next/server";

import {
  getWebsiteAdminContext,
} from "@/app/lib/website/admin";

import {
  isPeopleSection,
  validatePeople,
  type PeopleContent,
} from "@/app/lib/website/people";

import {
  loadPeopleDefaults,
} from "@/app/lib/website/people-server";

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

  if (!isPeopleSection(section)) {
    return reply({ error: "Unknown editor." }, 404);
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

    const content = (
      draft.data?.content ??
      published.data?.content ??
      await loadPeopleDefaults(auth.db, section)
    ) as PeopleContent;

    const previews: Record<string, string> = {};

    await Promise.all(
      content.profiles
        .filter(p => p.imagePath)
        .map(async p => {
          const result = await auth.db.storage
            .from("website-assets")
            .createSignedUrl(p.imagePath, 3600);

          if (result.data?.signedUrl) {
            previews[p.imagePath] =
              result.data.signedUrl;
          }
        })
    );

    return reply({
      content,
      previews,
      revision: draft.data?.revision ?? 0,
      updatedAt: draft.data?.updated_at ?? null,
    });
  } catch (error) {
    console.error("People editor load failed", error);

    return reply({
      error: "Unable to load profiles.",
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

  if (!isPeopleSection(section)) {
    return reply({ error: "Unknown editor." }, 404);
  }

  const origin = request.headers.get("origin");

  if (!origin || origin !== request.nextUrl.origin) {
    return reply({ error: "Invalid request origin." }, 403);
  }

  if (
    !request.headers.get("content-type")
      ?.includes("application/json")
  ) {
    return reply({ error: "Invalid content type." }, 415);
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
      return reply({ error: "Invalid revision." }, 400);
    }

    const validation = validatePeople(section, content);

    if (validation) {
      return reply({ error: validation }, 400);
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
          error: "Another administrator changed this draft. Reload before saving.",
        }, 409);
      }

      if (result.error.code === "42501") {
        return reply({ error: "Access denied." }, 403);
      }

      console.error("People draft save failed", result.error);

      return reply({
        error: "Unable to save draft. Check profile fields.",
      }, 400);
    }

    return reply(result.data);
  } catch (error) {
    console.error("People draft request failed", error);

    return reply({ error: "Unable to save draft." }, 400);
  }
}
