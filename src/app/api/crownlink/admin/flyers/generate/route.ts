import { NextResponse } from "next/server";
import { getFlyerAccess } from "@/app/lib/flyers/auth";
import { generateMatchFlyer } from "@/app/lib/flyers/generate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  try {
    const access = await getFlyerAccess(request);

    if (!access || access.role.role !== "admin") {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      );
    }

    const url = new URL(request.url);
    const matchId = url.searchParams.get("matchId");

    if (!matchId) {
      return NextResponse.json(
        { error: "Select a battle." },
        { status: 400 }
      );
    }

    const result = await generateMatchFlyer(matchId);

    return new Response(new Uint8Array(result.png), {
      headers: {
        "Content-Type": "image/png",
        "Content-Disposition":
          `inline; filename="${result.filename}"`,
        "Cache-Control": "private, no-store"
      }
    });

  } catch (error) {
    console.error("BATTLE FLYER GENERATION:", error);

    return NextResponse.json({
      error: error instanceof Error
        ? error.message
        : "Unable to generate battle flyer."
    }, { status: 500 });
  }
}
