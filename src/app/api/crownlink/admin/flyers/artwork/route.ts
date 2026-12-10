import { NextResponse } from "next/server";
import OpenAI from "openai";
import sharp from "sharp";
import { getFlyerAccess } from "@/app/lib/flyers/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(request: Request) {
  let reservation: string | null = null;
  let finishUsage: ((status: "completed" | "failed") => Promise<void>) | null = null;
  try {
    const access = await getFlyerAccess(request);

    if (!access || access.role.role !== "admin") {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      );
    }

    if (
      !process.env.OPENAI_API_KEY ||
      process.env.FLYER_AI_ENABLED !== "true"
    ) {
      return NextResponse.json(
        { error: "AI artwork generation has not been enabled yet." },
        { status: 503 }
      );
    }

    const body = await request.json();

    const title = String(body.title ?? "").trim().slice(0, 120);
    const theme = String(body.theme ?? "").trim().slice(0, 200);
    const instructions = String(body.instructions ?? "").trim().slice(0, 3000);

    if (!title || !instructions) {
      return NextResponse.json(
        { error: "Enter an event title and design instructions." },
        { status: 400 }
      );
    }

    const client = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
      maxRetries: 0,
      timeout: 100000
    });

    const prompt = `
Create a professional square TikTok LIVE battle promotional
flyer BACKGROUND TEMPLATE for Royals Bloodline.

Event title: ${title}
Theme: ${theme || "Luxury Royal"}
Design direction: ${instructions}

Required composition:
- Premium, dramatic, polished promotional artwork.
- Royals Bloodline branding at the top.
- Large, visually impressive event title.
- Two equally sized empty portrait areas, left and right.
- Both portrait openings must have solid near-black interiors.
- Keep portrait interiors free of decorations, reflections and text.
- Make both portrait openings symmetrical and vertically aligned.
- Clearly separate the dark portrait interiors from surrounding artwork.

- Decorative portrait frames matching the event theme.
- A prominent VS between the two portrait areas.
- Two completely blank username nameplates directly beneath their respective portraits.
- Make the nameplates wide, horizontal and internally smooth.
- Provide two separate horizontal date and time panels near the bottom.
- Date panel on the left, time panel on the right.
- Keep text panel interiors dark, uniform and free of decoration.
- Blank areas near the bottom for battle date and time.
- Strong visual hierarchy, luxurious details and lighting.
- Square composition, designed for social media.

IMPORTANT:
Do not include people, faces, sample usernames,
sample dates, sample times or placeholder lettering.
Leave the dynamic areas empty.
Do not include checkerboard transparency patterns.
The website will insert actual creator pictures,
usernames, dates and times afterward.
`;

    const model = process.env.FLYER_IMAGE_MODEL || "gpt-image-2.5-sunburst";

    const reserved = await access.db.rpc("crownlink_reserve_flyer_ai", {
      p_user_id: access.user.id,
      p_title: title,
      p_model: model
    });

    if (reserved.error || !reserved.data) {
      const reason = reserved.error?.message || "";

      if (reason.includes("AI_DAILY_LIMIT") ||
          reason.includes("AI_MONTHLY_LIMIT")) {
        return NextResponse.json(
          { error: "AI artwork generation limit reached." },
          { status: 429 }
        );
      }

      return NextResponse.json(
        { error: "AI artwork is disabled or usage controls are unavailable." },
        { status: 503 }
      );
    }

    reservation = reserved.data;

    finishUsage = async status => {
      const { error } = await access.db
        .from("crownlink_flyer_ai_usage")
        .update({
          status,
          completed_at: new Date().toISOString()
        })
        .eq("id", reservation);

      if (error) console.error("FLYER AI USAGE:", error);
    };

    const result = await client.images.generate({
      model,
      prompt,
      size: "1024x1024",
      quality: "high",
      n: 1
    });

    const encoded = result.data?.[0]?.b64_json;

    if (!encoded) {
      throw new Error("No artwork returned.");
    }

    const image = await sharp(
      Buffer.from(encoded, "base64")
    )
      .resize(1080, 1080, { fit: "cover" })
      .jpeg({ quality: 94 })
      .toBuffer();

    await finishUsage("completed");

    return new Response(new Uint8Array(image), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "private, no-store"
      }
    });

  } catch (error) {
    if (reservation && finishUsage) {
      await finishUsage("failed").catch(console.error);
    }

    console.error("FLYER AI ARTWORK ERROR:", error);

    return NextResponse.json(
      { error: "Artwork generation failed. Check the AI configuration or try again." },
      { status: 500 }
    );
  }
}
