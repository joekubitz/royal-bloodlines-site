import { NextResponse } from "next/server";
import { getPublishedSection } from "@/app/lib/website/public-sections";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: {
    params: Promise<{ section: string }>;
  }
) {
  const { section } = await params;

  if (section !== "branding" && section !== "application") {
    return NextResponse.json(
      { error: "Not found." },
      { status: 404 }
    );
  }

  const headers = {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };

  try {
    const content = await getPublishedSection(section);

    return NextResponse.json(
      { content },
      { headers }
    );
  } catch {
    return NextResponse.json(
      { error: "Website content temporarily unavailable." },
      { status: 503, headers }
    );
  }
}
