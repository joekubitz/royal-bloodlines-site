import { NextRequest, NextResponse } from "next/server";
import { getWebsiteAdminContext } from "@/app/lib/website/admin";
import { getPublishedPeople } from "@/app/lib/website/public-people";
import { loadPeopleDefaults } from "@/app/lib/website/people-server";
import {
  validatePeople,
  type PeopleContent,
} from "@/app/lib/website/people";

export const dynamic = "force-dynamic";

function respond(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function GET(request: NextRequest) {
  const context = await getWebsiteAdminContext();

  if (context.status !== 200) {
    return respond(
      { error: "Administrator access required." },
      context.status
    );
  }

  const mode = request.nextUrl.searchParams.get("mode") ?? "draft";

  if (!["draft", "live"].includes(mode)) {
    return respond({ error: "Invalid preview mode." }, 400);
  }

  try {
    let profiles = await getPublishedPeople("agents");
    let source = "live";

    if (mode === "draft") {
      const draft = await context.db
        .from("website_drafts")
        .select("content,revision")
        .eq("section_key", "agents")
        .maybeSingle();

      if (draft.error) {
        throw new Error("Unable to load saved draft.");
      }

      if (draft.data) {
        if (validatePeople("agents", draft.data.content)) {
          throw new Error("Invalid saved draft.");
        }

        profiles = (draft.data.content as PeopleContent).profiles;
        source = "draft";
      }
    }

    if (profiles === null) {
      const defaults = await loadPeopleDefaults(
        context.db,
        "agents"
      );

      profiles = defaults.profiles;
    }

    return respond({
      source,
      profiles: [...profiles]
        .filter(profile => profile.visible)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map(profile => ({
          id: profile.id,
          slug: profile.slug,
          name: profile.name,
        })),
    });
  } catch {
    return respond(
      { error: "Unable to load preview profiles." },
      503
    );
  }
}
