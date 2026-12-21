import {
  getPublishedSection,
  sectionEntries,
} from "@/app/lib/website/public-sections";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  getPublishedPeople,
  type PublicPeopleSection,
} from "@/app/lib/website/public-people";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function unavailable(status = 404) {
  return new NextResponse(null, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(request: NextRequest) {
  const path = request.nextUrl.searchParams.get("path");

  if (
    !path ||
    !/^(agents|recruiters|leadership|hall-of-fame|technology|branding)\/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(path)
  ) {
    return unavailable();
  }

  const section = path.split("/")[0];

  try {
    let authorized = false;

    if (
      section === "agents" ||
      section === "recruiters" ||
      section === "leadership"
    ) {
      const profiles = await getPublishedPeople(
        section as PublicPeopleSection
      );

      authorized = profiles?.some(
        profile => profile.imagePath === path
      ) ?? false;
    } else if (section === "branding") {
      const content = await getPublishedSection("branding");

      authorized = content?.logoPath === path;
    } else if (
      section === "technology" ||
      section === "hall-of-fame"
    ) {
      const content = await getPublishedSection(section);

      const entries = sectionEntries(
        content,
        section === "technology"
          ? "products"
          : "achievements"
      );

      authorized =
        content?.enabled === true &&
        entries.some(entry => entry.imagePath === path);
    }

    if (!authorized) return unavailable();

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!url || !key) {
      return unavailable(503);
    }

    const db = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const { data, error } = await db.storage
      .from("website-assets")
      .download(path);

    if (error || !data) {
      return unavailable();
    }

    const extension = path.split(".").pop();

    const mimeType =
      extension === "webp"
        ? "image/webp"
        : extension === "png"
          ? "image/png"
          : "image/jpeg";

    if (data.size > 5 * 1024 * 1024) {
      return unavailable();
    }

    return new NextResponse(await data.arrayBuffer(), {
      headers: {
        "Content-Type": mimeType,
        "Content-Length": String(data.size),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  } catch {
    return unavailable(503);
  }
}
