"use client";

import { useEffect, useRef } from "react";
import { protectPortraitFrame } from "@/app/lib/flyers/portrait-mask";
import type { PhotoArea } from "@/app/lib/flyers/flyer-layout";

export default function ProtectedPortrait({
  src,
  background,
  area
}: {
  src: string;
  background?: string;
  area: PhotoArea;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;

    function load(url: string): Promise<HTMLImageElement> {
      return new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = reject;
        image.src = url;
      });
    }

    async function draw() {
      const photo = await load(src);
      const artwork = background
        ? await load(background).catch(() => null)
        : null;

      if (cancelled || !ref.current) return;

      const canvas = ref.current;
      const width = Math.round(area.width);
      const height = Math.round(area.height);

      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const scale = Math.max(
        width / photo.naturalWidth,
        height / photo.naturalHeight
      ) * ((area.zoom ?? 100) / 100);

      const w = photo.naturalWidth * scale;
      const h = photo.naturalHeight * scale;

      ctx.drawImage(
        photo,
        (width - w) * ((area.focusX ?? 50) / 100),
        (height - h) * ((area.focusY ?? 50) / 100),
        w,
        h
      );

      if (!artwork) return;

      const mask = document.createElement("canvas");
      mask.width = width;
      mask.height = height;

      const m = mask.getContext("2d");
      if (!m) return;

      m.drawImage(
        artwork,
        -area.x,
        -area.y,
        1080,
        1080
      );

      const pixels = m.getImageData(
        0, 0, width, height
      );

      if (
        protectPortraitFrame(
          pixels.data, width, height
        )
      ) {
        m.putImageData(pixels, 0, 0);
        ctx.globalCompositeOperation = "destination-in";
        ctx.drawImage(mask, 0, 0);
        ctx.globalCompositeOperation = "source-over";
      }
    }

    void draw().catch(console.error);

    return () => {
      cancelled = true;
    };
  }, [
    src,
    background,
    area.x,
    area.y,
    area.width,
    area.height,
    area.zoom,
    area.focusX,
    area.focusY
  ]);

  return (
    <canvas
      ref={ref}
      className="pointer-events-none h-full w-full"
    />
  );
}
