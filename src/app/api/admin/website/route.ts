import { NextResponse } from "next/server";
import {
  getWebsiteAdminContext,
  getWebsiteOverview,
} from "@/app/lib/website/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const context = await getWebsiteAdminContext();

    if (context.status !== 200) {
      return NextResponse.json(
        { error: "Website administration unavailable." },
        {
          status: context.status,
          headers: { "Cache-Control": "private, no-store" },
        }
      );
    }

    const overview = await getWebsiteOverview(context.db);

    return NextResponse.json(overview, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to load Website Management." },
      {
        status: 500,
        headers: { "Cache-Control": "private, no-store" },
      }
    );
  }
}
