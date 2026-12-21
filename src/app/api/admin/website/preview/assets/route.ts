import { NextRequest, NextResponse } from "next/server";
import { getWebsiteAdminContext } from "@/app/lib/website/admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; sandbox",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Vary": "Cookie",
};

function unavailable(status: number) {
  return new NextResponse(null, { status, headers });
}

export async function GET(request: NextRequest) {
  const context = await getWebsiteAdminContext();

  if (context.status !== 200) {
    return unavailable(context.status);
  }

  const path = request.nextUrl.searchParams.get("path");

  if (
    !path ||
    !/^(agents|recruiters|leadership|hall-of-fame|technology|branding)\/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(path)
  ) {
    return unavailable(404);
  }

  try {
    const { data, error } = await context.db.storage
      .from("website-assets")
      .download(path);

    if (error || !data) {
      return unavailable(404);
    }

    if (data.size > 5 * 1024 * 1024) {
      return unavailable(413);
    }

    const extension = path.split(".").pop();

    const mime =
      extension === "webp"
        ? "image/webp"
        : extension === "png"
          ? "image/png"
          : "image/jpeg";

    return new NextResponse(await data.arrayBuffer(), {
      headers: {
        ...headers,
        "Content-Type": mime,
        "Content-Length": String(data.size),
      },
    });

  } catch {
    return unavailable(503);
  }
}
