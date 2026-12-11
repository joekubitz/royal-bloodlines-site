import type { PhotoArea } from "./flyer-layout";

type Candidate = {
  x: number;
  y: number;
  width: number;
  height: number;
  score: number;
};

export async function detectPortraitAreas(file: File): Promise<{
  photoOne: PhotoArea;
  photoTwo: PhotoArea;
} | null> {
  const size = 270;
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

    if (!ctx) return null;

    ctx.drawImage(image, 0, 0, size, size);

    const pixels = ctx.getImageData(0, 0, size, size).data;
    const visited = new Uint8Array(size * size);
    const dark = new Uint8Array(size * size);

    for (let i = 0; i < dark.length; i++) {
      const p = i * 4;
      dark[i] = Math.max(
        pixels[p], pixels[p + 1], pixels[p + 2]
      ) < 65 ? 1 : 0;
    }

    const candidates: Candidate[] = [];

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const start = y * size + x;

        if (visited[start] || !dark[start]) continue;

        const queue = [start];
        visited[start] = 1;

        let minX = x;
        let maxX = x;
        let minY = y;
        let maxY = y;

        for (let head = 0; head < queue.length; head++) {
          const index = queue[head];
          const px = index % size;
          const py = Math.floor(index / size);

          minX = Math.min(minX, px);
          maxX = Math.max(maxX, px);
          minY = Math.min(minY, py);
          maxY = Math.max(maxY, py);

          const neighbors = [
            px > 0 ? index - 1 : -1,
            px < size - 1 ? index + 1 : -1,
            py > 0 ? index - size : -1,
            py < size - 1 ? index + size : -1
          ];

          for (const next of neighbors) {
            if (
              next >= 0 &&
              !visited[next] &&
              dark[next]
            ) {
              visited[next] = 1;
              queue.push(next);
            }
          }
        }

        const width = maxX - minX + 1;
        const height = maxY - minY + 1;
        const ratio = width / height;
        const density = queue.length / (width * height);
        const centerY = minY + height / 2;

        if (
          width < size * 0.15 ||
          width > size * 0.48 ||
          height < size * 0.15 ||
          height > size * 0.60 ||
          ratio < 0.55 ||
          ratio > 1.6 ||
          density < 0.45 ||
          centerY < size * 0.30 ||
          centerY > size * 0.80 ||
          minX === 0 || minY === 0 ||
          maxX === size - 1 || maxY === size - 1
        ) continue;

        candidates.push({
          x: minX,
          y: minY,
          width,
          height,
          score: queue.length * density
        });
      }
    }

    const left = candidates.filter(
      c => c.x + c.width / 2 < size / 2
    );

    const right = candidates.filter(
      c => c.x + c.width / 2 > size / 2
    );

    let best: [Candidate, Candidate] | null = null;
    let bestScore = 0;

    for (const a of left) {
      for (const b of right) {
        const widthRatio =
          Math.min(a.width, b.width) /
          Math.max(a.width, b.width);

        const heightRatio =
          Math.min(a.height, b.height) /
          Math.max(a.height, b.height);

        const verticalDifference = Math.abs(
          a.y + a.height / 2 - b.y - b.height / 2
        );

        if (
          widthRatio < 0.70 ||
          heightRatio < 0.70 ||
          verticalDifference > size * 0.10 ||
          a.x + a.width >= b.x
        ) continue;

        const score =
          (a.score + b.score) *
          widthRatio * heightRatio /
          (1 + verticalDifference / 20);

        if (score > bestScore) {
          bestScore = score;
          best = [a, b];
        }
      }
    }

    if (!best) return null;

    function convert(c: Candidate): PhotoArea {
      const scale = 1080 / size;
      const density = c.score / (c.width * c.height);

      return {
        x: Math.round(c.x * scale),
        y: Math.round(c.y * scale),
        width: Math.round(c.width * scale),
        height: Math.round(c.height * scale),
        shape: density > 0.82 ? "rectangle" : "circle",
        zoom: 100,
        focusX: 50,
        focusY: 50
      };
    }

    return {
      photoOne: convert(best[0]),
      photoTwo: convert(best[1])
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
