import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { getWebsiteAdminContext } from "@/app/lib/website/admin";
import {
  isContentSection,
  validImagePath,
} from "@/app/lib/website/content";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = {
  params: Promise<{ section: string }>;
};

function reply(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function GET(
  request: NextRequest,
  context: Context
) {
  const auth = await getWebsiteAdminContext();

  if (auth.status !== 200) {
    return reply({ error: "Access denied." }, auth.status);
  }

  const { section } = await context.params;
  const path = request.nextUrl.searchParams.get("path") || "";

  if (
    !isContentSection(section) ||
    !path ||
    !validImagePath(section, path)
  ) {
    return reply({ error: "Invalid asset." }, 400);
  }

  const result = await auth.db.storage
    .from("website-assets")
    .createSignedUrl(path, 300);

  if (result.error || !result.data?.signedUrl) {
    return reply({ error: "Asset unavailable." }, 404);
  }

  return reply({ url: result.data.signedUrl });
}

export async function POST(
  request: NextRequest,
  context: Context
) {
  const auth = await getWebsiteAdminContext();

  if (auth.status !== 200) {
    return reply({ error: "Access denied." }, auth.status);
  }

  const { section } = await context.params;

  if (!["hall-of-fame", "technology", "branding"].includes(section)) {
    return reply({ error: "Uploads unavailable." }, 400);
  }

  if (request.headers.get("origin") !== request.nextUrl.origin) {
    return reply({ error: "Invalid origin." }, 403);
  }

  try {
    const form = await request.formData();
    const file = form.get("file");

    if (
      !(file instanceof File) ||
      file.size === 0 ||
      file.size > 5 * 1024 * 1024 ||
      !["image/jpeg", "image/png", "image/webp"].includes(file.type)
    ) {
      return reply({
        error: "Select a JPG, PNG or WebP image under 5 MB.",
      }, 400);
    }

    const input = Buffer.from(await file.arrayBuffer());

    const image = sharp(input, {
      limitInputPixels: 25000000,
      failOn: "error",
    });

    const metadata = await image.metadata();

    if (
      !metadata.format ||
      !["jpeg", "png", "webp"].includes(metadata.format)
    ) {
      return reply({ error: "Unsupported image." }, 400);
    }

    const output = await image
      .rotate()
      .resize({
        width: 2000,
        height: 2000,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 88 })
      .toBuffer();

    if (output.length > 5 * 1024 * 1024) {
      return reply({ error: "Processed image is too large." }, 400);
    }

    const path = section + "/" + randomUUID() + ".webp";

    const uploaded = await auth.db.storage
      .from("website-assets")
      .upload(path, output, {
        contentType: "image/webp",
        upsert: false,
      });

    if (uploaded.error) throw uploaded.error;

    return reply({ path });
  } catch (error) {
    console.error("Website image upload failed", error);
    return reply({ error: "Unable to upload image." }, 400);
  }
}
