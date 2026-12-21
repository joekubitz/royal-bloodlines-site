import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import sharp from "sharp";

import {
  getWebsiteAdminContext,
} from "@/app/lib/website/admin";

import {
  isPeopleSection,
} from "@/app/lib/website/people";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function reply(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
    },
  });
}

export async function POST(
  request: NextRequest,
  context: {
    params: Promise<{ section: string }>;
  }
) {
  const auth = await getWebsiteAdminContext();

  if (auth.status !== 200) {
    return reply(
      { error: "Administrator access required." },
      auth.status
    );
  }

  const { section } = await context.params;

  if (!isPeopleSection(section)) {
    return reply({ error: "Unknown editor." }, 404);
  }

  if (
    request.headers.get("origin") !==
    request.nextUrl.origin
  ) {
    return reply({ error: "Invalid request origin." }, 403);
  }

  const length = Number(
    request.headers.get("content-length") ?? 0
  );

  if (length > 5500000) {
    return reply({ error: "Maximum file size is 5 MB." }, 413);
  }

  try {
    const form = await request.formData();
    const file = form.get("file");

    if (!(file instanceof File)) {
      return reply({ error: "Select a photograph." }, 400);
    }

    if (file.size > 5242880 || file.size === 0) {
      return reply({ error: "Maximum file size is 5 MB." }, 413);
    }

    const bytes = Buffer.from(await file.arrayBuffer());

    const image = sharp(bytes, {
      limitInputPixels: 25000000,
      failOn: "error",
    });

    const metadata = await image.metadata();

    if (
      !["jpeg", "png", "webp"]
        .includes(metadata.format ?? "")
    ) {
      return reply({
        error: "Use a JPG, PNG or WebP photograph.",
      }, 400);
    }

    const processed = await image
      .rotate()
      .resize(1600, 1600, {
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 88 })
      .toBuffer();

    const path = section + "/" + randomUUID() + ".webp";

    const uploaded = await auth.db.storage
      .from("website-assets")
      .upload(path, processed, {
        contentType: "image/webp",
        upsert: false,
      });

    if (uploaded.error) throw uploaded.error;

    const preview = await auth.db.storage
      .from("website-assets")
      .createSignedUrl(path, 3600);

    if (preview.error) throw preview.error;

    return reply({
      path,
      preview: preview.data.signedUrl,
    });
  } catch (error) {
    console.error("Website photograph upload failed", error);

    return reply({
      error: "Unable to process or upload photograph.",
    }, 400);
  }
}
