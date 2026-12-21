import { NextRequest, NextResponse } from "next/server";
import { getWebsiteAdminContext } from "@/app/lib/website/admin";
import {
  normalizeHomepage,
  validateHomepage,
} from "@/app/lib/website/homepage";

export const dynamic = "force-dynamic";

function reply(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function GET() {
  try {
    const context = await getWebsiteAdminContext();

    if (context.status !== 200) {
      return reply({ error: "Administrator access required." }, context.status);
    }

    const [draft, published] = await Promise.all([
      context.db.from("website_drafts")
        .select("content, revision, updated_at")
        .eq("section_key", "homepage")
        .maybeSingle(),

      context.db.from("website_published")
        .select("content, version")
        .eq("section_key", "homepage")
        .maybeSingle(),
    ]);

    if (draft.error || published.error) {
      return reply({ error: "Unable to load homepage content." }, 500);
    }

    return reply({
      content: normalizeHomepage(
        draft.data?.content ?? published.data?.content
      ),
      revision: draft.data?.revision ?? 0,
      updatedAt: draft.data?.updated_at ?? null,
      publishedVersion: published.data?.version ?? null,
    });
  } catch {
    return reply({ error: "Unable to load homepage editor." }, 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const context = await getWebsiteAdminContext();

    if (context.status !== 200) {
      return reply({ error: "Administrator access required." }, context.status);
    }

    const origin = request.headers.get("origin");
    const host = request.headers.get("host");

    if (!origin || !host || new URL(origin).host !== host) {
      return reply({ error: "Invalid request origin." }, 403);
    }

    if (!request.headers.get("content-type")?.includes("application/json")) {
      return reply({ error: "JSON content required." }, 415);
    }

    const raw = await request.text();

    if (new TextEncoder().encode(raw).length > 65536) {
      return reply({ error: "Content is too large." }, 413);
    }

    let body;

    try {
      body = JSON.parse(raw);
    } catch {
      return reply({ error: "Invalid request." }, 400);
    }

    if (!body || !Number.isSafeInteger(body.revision) || body.revision < 0) {
      return reply({ error: "Invalid draft revision." }, 400);
    }

    let content;

    try {
      content = validateHomepage(body.content);
    } catch (error) {
      return reply({
        error: error instanceof Error ? error.message : "Invalid content.",
      }, 400);
    }

    const { data, error } = await context.db.rpc(
      "website_save_draft",
      {
        p_section_key: "homepage",
        p_content: content,
        p_expected_revision: body.revision,
      }
    );

    if (error) {
      if (error.code === "40001") {
        return reply({
          error: "Another administrator changed this draft. Copy your unsaved changes and reload before saving again.",
        }, 409);
      }

      if (error.code === "42501") {
        return reply({ error: "Administrator access required." }, 403);
      }

      console.error("Homepage draft save failed:", error.code);
      return reply({ error: "Unable to save homepage draft." }, 500);
    }

    return reply(data);
  } catch {
    return reply({ error: "Unable to save homepage draft." }, 500);
  }
}
