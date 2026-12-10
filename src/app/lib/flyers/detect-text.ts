import type {
  FlyerLayout,
  TextArea,
  PhotoArea
} from "./flyer-layout";

type TextKey = "usernameOne" | "usernameTwo" | "date" | "time";

export async function detectTextAreas(
  file: File,
  portraits: Pick<FlyerLayout, "photoOne" | "photoTwo">
): Promise<Partial<Record<TextKey, Partial<TextArea>>>> {
  const size = 270;
  const scale = 1080 / size;
  const url = URL.createObjectURL(file);

  try {
    const image = new Image();
    image.src = url;
    await image.decode();

    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;

    const ctx = canvas.getContext("2d", {
      willReadFrequently: true
    });

    if (!ctx) return {};

    ctx.drawImage(image, 0, 0, size, size);

    const pixels = ctx.getImageData(0, 0, size, size).data;

    function findPanel(
      centerX: number,
      startY: number,
      endY: number,
      targetWidth: number,
      targetHeight: number
    ): Partial<TextArea> | null {
      const w = Math.round(targetWidth / scale);
      const h = Math.round(targetHeight / scale);
      let best: { x: number; y: number; score: number } | null = null;

      for (
        let y = Math.max(0, Math.round(startY / scale));
        y + h <= Math.min(size, Math.round(endY / scale));
        y += 2
      ) {
        for (let offset = -12; offset <= 12; offset += 3) {
          const x = Math.round(centerX / scale - w / 2 + offset);

          if (x < 0 || x + w >= size) continue;

          let count = 0;
          let sum = 0;
          let squared = 0;
          let edges = 0;

          for (let py = y; py < y + h; py += 2) {
            for (let px = x; px < x + w; px += 2) {
              const i = (py * size + px) * 4;

              const brightness =
                pixels[i] * 0.299 +
                pixels[i + 1] * 0.587 +
                pixels[i + 2] * 0.114;

              const j = i + 4;

              const neighbor =
                pixels[j] * 0.299 +
                pixels[j + 1] * 0.587 +
                pixels[j + 2] * 0.114;

              sum += brightness;
              squared += brightness * brightness;
              edges += Math.abs(brightness - neighbor);
              count++;
            }
          }

          if (!count) continue;

          const mean = sum / count;
          const variance = Math.max(0, squared / count - mean * mean);

          const score =
            150 -
            Math.sqrt(variance) * 1.8 -
            edges / count * 2 -
            mean * 0.3 -
            Math.abs(offset) * 0.5;

          if (!best || score > best.score) {
            best = { x, y, score };
          }
        }
      }

      if (!best || best.score < 65) return null;

      return {
        x: Math.round(best.x * scale + 8),
        y: Math.round((best.y + h / 2) * scale),
        width: Math.round(w * scale - 16),
        fontSize: Math.max(12, Math.min(38, Math.round(h * scale * 0.58)))
      };
    }

    function username(photo: PhotoArea) {
      return findPanel(
        photo.x + photo.width / 2,
        photo.y + photo.height,
        Math.min(930, photo.y + photo.height + 130),
        Math.min(420, photo.width),
        44
      );
    }

    const one = username(portraits.photoOne);
    const two = username(portraits.photoTwo);

    const bottom = Math.max(
      portraits.photoOne.y + portraits.photoOne.height,
      portraits.photoTwo.y + portraits.photoTwo.height,
      one?.y ?? 0,
      two?.y ?? 0
    ) + 55;

    const date = findPanel(270, Math.max(820, bottom), 1040, 390, 44);
    const time = findPanel(810, Math.max(820, bottom), 1040, 390, 44);

    return {
      ...(one ? { usernameOne: one } : {}),
      ...(two ? { usernameTwo: two } : {}),
      ...(date ? { date } : {}),
      ...(time ? { time } : {})
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
