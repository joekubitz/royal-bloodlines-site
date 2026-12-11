// Shared portrait masking for browser and server rendering.
export function protectPortraitFrame(
  pixels: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number
): boolean {
  const center = (
    Math.floor(height / 2) * width +
    Math.floor(width / 2)
  ) * 4;

  const centerBrightness = Math.max(
    pixels[center],
    pixels[center + 1],
    pixels[center + 2]
  );

  // Only activate automatically for dark portrait openings.
  if (centerBrightness > 75) return false;

  let darkPixels = 0;

  for (let i = 0; i < pixels.length; i += 4) {
    if (
      Math.max(
        pixels[i],
        pixels[i + 1],
        pixels[i + 2]
      ) < 75
    ) darkPixels++;
  }

  if (darkPixels < width * height * 0.35) {
    return false;
  }

  for (let i = 0; i < pixels.length; i += 4) {
    const brightness = Math.max(
      pixels[i],
      pixels[i + 1],
      pixels[i + 2]
    );

    const opacity = Math.max(
      0,
      Math.min(1, (100 - brightness) / 55)
    );

    pixels[i] = 255;
    pixels[i + 1] = 255;
    pixels[i + 2] = 255;
    pixels[i + 3] = Math.round(opacity * 255);
  }

  return true;
}
