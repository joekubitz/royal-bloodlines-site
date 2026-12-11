import { after } from "next/server";
import { automaticallyGenerateFlyers } from "@/app/lib/flyers/automatic";
import { NextResponse } from "next/server";
import { getFlyerAccess } from "@/app/lib/flyers/auth";
import { normalizeFlyerImage } from "@/app/lib/flyers/images";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const access = await getFlyerAccess(request);

  if (!access || !["creator", "agent", "admin"].includes(access.role.role)) {
    return NextResponse.json(
      { error: "Active member access required." },
      { status: 403 }
    );
  }

  const { db, user } = access;

  const { data, error } = await db
    .from("crownlink_flyer_photos")
    .select("storage_path,updated_at")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { error: "Unable to load battle picture." },
      { status: 500 }
    );
  }

  if (!data) {
    return NextResponse.json({
      success: true,
      photo: null
    });
  }

  const signed = await db.storage
    .from("battle-photos")
    .createSignedUrl(data.storage_path, 300);

  if (signed.error) {
    return NextResponse.json(
      { error: "Unable to open battle picture." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    success: true,
    photo: signed.data.signedUrl,
    updated_at: data.updated_at
  }, {
    headers: { "Cache-Control": "private, no-store" }
  });
}

export async function POST(request: Request) {
  try {
    const access = await getFlyerAccess(request);

    if (!access || !["creator", "agent", "admin"].includes(access.role.role)) {
      return NextResponse.json(
        { error: "Active member access required." },
        { status: 403 }
      );
    }

    const { db, user } = access;
    const form = await request.formData();
    const file = form.get("photo");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Select a profile picture." },
        { status: 400 }
      );
    }

    let image: Buffer;

    try {
      image = await normalizeFlyerImage(file, 1600);
    } catch {
      return NextResponse.json(
        { error: "Choose a valid JPG, PNG or WebP under 4 MB." },
        { status: 400 }
      );
    }

    const path = `${user.id}/battle-picture.png`;

    const upload = await db.storage
      .from("battle-photos")
      .upload(path, image, {
        contentType: "image/png",
        upsert: true,
        cacheControl: "0"
      });

    if (upload.error) throw upload.error;

    const saved = await db
      .from("crownlink_flyer_photos")
      .upsert({
        user_id: user.id,
        storage_path: path,
        updated_by: user.id,
        updated_at: new Date().toISOString()
      }, { onConflict: "user_id" });

    // Retry affected flyers after the picture is saved.

    if (saved.error) throw saved.error;

    after(async () => {
      try {
        const { data: matches, error } = await db
          .from("crownlink_matches")
          .select("id")
          .eq("status", "approved")
          .or(
            `creator_one_id.eq.${user.id},creator_two_id.eq.${user.id}`
          );

        if (error) throw error;

        await automaticallyGenerateFlyers(
          (matches ?? []).map(match => match.id)
        );
      } catch (error) {
        console.error("BATTLE PHOTO FLYER REFRESH:", error);
      }
    });


    const signed = await db.storage
      .from("battle-photos")
      .createSignedUrl(path, 300);

    return NextResponse.json({
      success: true,
      photo: signed.data?.signedUrl ?? null
    });
  } catch (error) {
    console.error("BATTLE PHOTO ERROR", error);

    return NextResponse.json(
      { error: "Unable to save battle picture." },
      { status: 500 }
    );
  }
}
