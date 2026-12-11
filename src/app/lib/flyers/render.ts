import sharp from "sharp";
import { protectPortraitFrame } from "./portrait-mask";

import {
  defaultFlyerLayout,
  type FlyerLayout,
  type PhotoArea,
  type TextArea
} from "./flyer-layout";

export { defaultFlyerLayout } from "./flyer-layout";
export type { FlyerLayout, PhotoArea, TextArea } from "./flyer-layout";

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

async function renderPhoto(
  image: Buffer,
  area: PhotoArea
) {
  const width = Math.round(area.width);
  const height = Math.round(area.height);

  const zoom = (area.zoom ?? 100) / 100;
  const focusX = (area.focusX ?? 50) / 100;
  const focusY = (area.focusY ?? 50) / 100;

  const oriented = await sharp(image)
    .rotate()
    .ensureAlpha()
    .png()
    .toBuffer();

  const metadata = await sharp(oriented).metadata();

  const sourceWidth = metadata.width!;
  const sourceHeight = metadata.height!;

  const scale = Math.max(
    width / sourceWidth,
    height / sourceHeight
  ) * zoom;

  const scaledWidth = Math.max(
    width, Math.ceil(sourceWidth * scale)
  );

  const scaledHeight = Math.max(
    height, Math.ceil(sourceHeight * scale)
  );

  const scaled = await sharp(oriented)
    .resize(scaledWidth, scaledHeight, { fit: "fill" })
    .png()
    .toBuffer();

  const resized = await sharp(scaled)
    .extract({
      left: Math.round((scaledWidth - width) * focusX),
      top: Math.round((scaledHeight - height) * focusY),
      width,
      height
    })
    .png()
    .toBuffer();

  if (area.shape === "rectangle") return resized;

  const mask = Buffer.from(
    `<svg width="${width}" height="${height}">
      <ellipse
        cx="${width / 2}"
        cy="${height / 2}"
        rx="${width / 2}"
        ry="${height / 2}"
        fill="white"/>
    </svg>`
  );

  return sharp(resized)
    .composite([{ input: mask, blend: "dest-in" }])
    .png()
    .toBuffer();
}

async function protectPhoto(
  photo: Buffer,
  background: Buffer,
  area: PhotoArea
) {
  const width = Math.round(area.width);
  const height = Math.round(area.height);

  const pixels = await sharp(background)
    .extract({
      left: Math.round(area.x),
      top: Math.round(area.y),
      width,
      height
    })
    .ensureAlpha()
    .raw()
    .toBuffer();

  if (!protectPortraitFrame(pixels, width, height)) {
    return photo;
  }

  const mask = await sharp(pixels, {
    raw: { width, height, channels: 4 }
  }).png().toBuffer();

  return sharp(photo)
    .composite([{ input: mask, blend: "dest-in" }])
    .png()
    .toBuffer();
}

function renderText(value: string, area: TextArea) {
  const length = Math.max(1, Array.from(value).length);
  const fontSize = Math.min(
    area.fontSize,
    area.width / (length * 0.64)
  );

  const family = area.font === "royal"
    ? "DejaVu Serif, Georgia, serif"
    : "DejaVu Sans, Arial, sans-serif";

  const shadow = area.shadow
    ? `<text x="${area.x + area.width / 2 + 2}"
        y="${area.y + 3}"
        text-anchor="middle"
        dominant-baseline="middle"
        font-family="${family}"
        font-weight="${area.font === "bold" ? 900 : 700}"
        font-size="${fontSize}"
        fill="#000000"
        opacity="0.65">${escapeXml(value)}</text>`
    : "";

  return `
    ${shadow}
    <text
      x="${area.x + area.width / 2}"
      y="${area.y}"
      text-anchor="middle"
      dominant-baseline="middle"
      font-family="${family}"
      font-weight="${area.font === "bold" ? 900 : 700}"
      font-size="${fontSize}"
      fill="${area.color}"
      stroke="${area.outlineColor ?? "#16091E"}"
      stroke-width="${area.outlineWidth ?? 1}"
      paint-order="stroke fill"
    >${escapeXml(value)}</text>
  `;
}

export async function renderBattleFlyer(input: {
  background: Buffer;
  photoOne: Buffer;
  photoTwo: Buffer;
  usernameOne: string;
  usernameTwo: string;
  date: string;
  time: string;
  layout?: FlyerLayout;
}) {
  const layout = input.layout ?? defaultFlyerLayout;

  const background = await sharp(input.background)
    .resize(1080, 1080, { fit: "fill" })
    .png()
    .toBuffer();

  const [rawOne, rawTwo] = await Promise.all([
    renderPhoto(input.photoOne, layout.photoOne),
    renderPhoto(input.photoTwo, layout.photoTwo)
  ]);

  const [photoOne, photoTwo] = await Promise.all([
    protectPhoto(rawOne, background, layout.photoOne),
    protectPhoto(rawTwo, background, layout.photoTwo)
  ]);

  const text = Buffer.from(`
    <svg width="1080" height="1080"
      xmlns="http://www.w3.org/2000/svg">
      ${renderText(input.usernameOne, layout.usernameOne)}
      ${renderText(input.usernameTwo, layout.usernameTwo)}
      ${renderText(input.date, layout.date)}
      ${renderText(input.time, layout.time)}
    </svg>
  `);

  return sharp(background)
    .composite([
      {
        input: photoOne,
        left: layout.photoOne.x,
        top: layout.photoOne.y
      },
      {
        input: photoTwo,
        left: layout.photoTwo.x,
        top: layout.photoTwo.y
      },
      { input: text, left: 0, top: 0 }
    ])
    .png()
    .toBuffer();
}
