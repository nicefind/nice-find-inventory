/** Client-side photo cleanup for the Shoot Flow.
 *
 * Honest scope: this is a light/white-balance pass, NOT background
 * removal — real cut-out needs a segmentation model the app does not
 * have. The preset brightens the shot, lifts the white point and crops
 * to a 1:1 square at 1600px (the eBay listing spec), and the original is
 * always kept. Shoot on a plain white background for the best result;
 * pale or reflective items still need a human eye on the edges.
 */

export interface CleanupOptions {
  /** 0 | 90 | 180 | 270 — clockwise rotation before anything else. */
  rotate: number;
  /** Crop to a centred 1:1 square. */
  cropSquare: boolean;
  /** 1 = unchanged. White preset uses ~1.15. */
  brightness: number;
  /** 1 = unchanged. White preset uses ~1.08. */
  contrast: number;
}

export const WHITE_PRESET: CleanupOptions = {
  rotate: 0,
  cropSquare: true,
  brightness: 1.15,
  contrast: 1.08,
};

export const NEAR_WHITE_PRESET: CleanupOptions = {
  rotate: 0,
  cropSquare: true,
  brightness: 1.06,
  contrast: 1.03,
};

export const ORIGINAL_PRESET: CleanupOptions = {
  rotate: 0,
  cropSquare: false,
  brightness: 1,
  contrast: 1,
};

async function loadBitmap(url: string): Promise<ImageBitmap> {
  const res = await fetch(url);
  const blob = await res.blob();
  return createImageBitmap(blob);
}

/** Apply the cleanup to a photo URL and return a JPEG blob (1600px max). */
export async function applyCleanup(url: string, opts: CleanupOptions): Promise<Blob> {
  const bitmap = await loadBitmap(url);
  const rotated = opts.rotate === 90 || opts.rotate === 270;
  const w = rotated ? bitmap.height : bitmap.width;
  const h = rotated ? bitmap.width : bitmap.height;
  const side = opts.cropSquare ? Math.min(w, h) : Math.max(w, h);
  const scale = Math.min(1, 1600 / side);
  const outW = opts.cropSquare ? Math.round(side * scale) : Math.round(w * scale);
  const outH = opts.cropSquare ? Math.round(side * scale) : Math.round(h * scale);

  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not available");
  ctx.filter = `brightness(${opts.brightness}) contrast(${opts.contrast})`;
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate((opts.rotate * Math.PI) / 180);
  const dw = Math.round(w * scale);
  const dh = Math.round(h * scale);
  if (opts.cropSquare) {
    const sx = (w - side) / 2;
    const sy = (h - side) / 2;
    ctx.drawImage(bitmap, sx, sy, side, side, -outW / 2, -outH / 2, outW, outH);
  } else {
    ctx.drawImage(bitmap, -dw / 2, -dh / 2, dw, dh);
  }
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
  if (!blob) throw new Error("Could not export cleaned photo");
  return blob;
}
