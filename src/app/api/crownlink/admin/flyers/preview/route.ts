import { NextResponse } from "next/server";
import { getFlyerAccess } from "@/app/lib/flyers/auth";
import { normalizeFlyerImage } from "@/app/lib/flyers/images";
import { validateFlyerLayout } from "@/app/lib/flyers/flyer-layout";
import { renderBattleFlyer } from "@/app/lib/flyers/render";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const access = await getFlyerAccess(request);

    if (!access || access.role.role !== "admin") {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      );
    }

    const form = await request.formData();

    const background = form.get("background");
    const photoOne = form.get("photoOne");
    const photoTwo = form.get("photoTwo");

    if (
      !(background instanceof File) ||
      !(photoOne instanceof File) ||
      !(photoTwo instanceof File)
    ) {
      return NextResponse.json(
        { error: "Upload a template and two pictures." },
        { status: 400 }
      );
    }

    let layout;

    try {
      const raw = form.get("layout");
      layout = raw
        ? validateFlyerLayout(JSON.parse(String(raw)))
        : undefined;
    } catch {
      return NextResponse.json(
        { error: "Invalid flyer layout." },
        { status: 400 }
      );
    }

    const images = await Promise.all([
      normalizeFlyerImage(background),
      normalizeFlyerImage(photoOne),
      normalizeFlyerImage(photoTwo)
    ]);

    const image = await renderBattleFlyer({
      layout,
      background: images[0],
      photoOne: images[1],
      photoTwo: images[2],
      usernameOne: String(form.get("usernameOne") ?? "").slice(0, 50),
      usernameTwo: String(form.get("usernameTwo") ?? "").slice(0, 50),
      date: String(form.get("date") ?? "").slice(0, 60),
      time: String(form.get("time") ?? "").slice(0, 40)
    });

    return new NextResponse(new Uint8Array(image), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "private, no-store"
      }
    });
  } catch (error) {
    console.error("FLYER PREVIEW ERROR", error);

    return NextResponse.json(
      { error: "Unable to generate flyer. Check your images." },
      { status: 500 }
    );
  }
}
