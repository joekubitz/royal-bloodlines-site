import sharp from "sharp";

export async function normalizeFlyerImage(
  file: File,
  maxSize = 2048
) {
  if (!file.size || file.size > 4 * 1024 * 1024) {
    throw new Error("Choose an image smaller than 4 MB.");
  }

  const input = Buffer.from(await file.arrayBuffer());

  const image = sharp(input, {
    limitInputPixels: 25000000,
    failOn: "error"
  });

  const metadata = await image.metadata();

  if (!["jpeg", "png", "webp"].includes(metadata.format ?? "")) {
    throw new Error("Only JPG, PNG and WebP images are supported.");
  }

  return image
    .rotate()
    .resize(maxSize, maxSize, {
      fit: "inside",
      withoutEnlargement: true
    })
    .png()
    .toBuffer();
}
