/** Client-side photo cleanup for the Shoot Flow.
 *
 * Honest scope: this is a light/white-balance pass, NOT background
 * removal — real cut-out needs a segmentation model the app does not
 * have. The white/near-white presets now measure the white point from
 * the photo itself (the near-white pixels of the background, the way
 * Google Photos enhance neutralises a cast) instead of a fixed
 * brightness lift: per-channel gains bring the measured white patch to
 * a neutral target, a soft shoulder above 235 protects bright item
 * detail from clipping, and a gentle luminance levels pass adds a
 * little contrast without shifting hues. The original is always kept.
 * Shoot on a plain white background for the best result; pale or
 * reflective items still need a human eye on the edges.
 *
 * Framing rule (10 Dec 2026): the photo's aspect ratio is always
 * kept - never a square crop, which cuts the head and feet off a
 * portrait figure. This pass never crops at all: the whole frame is
 * kept, because it cannot see where the item ends, so the white-space
 * margin around the item is the shooter's framing (and, in a batch,
 * Nice Agent's item-aware crop, which pads the item to ~72% of the
 * frame with an even white margin). If a photo is shot too tight,
 * re-shoot it wider rather than expecting this pass to invent space.
 */

export interface CleanupOptions {
  /** 0 | 90 | 180 | 270 — clockwise rotation before anything else. */
  rotate: number;
  /** 1 = unchanged. White preset uses ~1.15. */
  brightness: number;
  /** 1 = unchanged. White preset uses ~1.08. */
  contrast: number;
  /** Measure the white point from the photo's near-white pixels and
   *  neutralise the colour cast (white/near-white presets). Off for
   *  the original preset — the photo is left exactly as shot. */
  autoWhiteBalance: boolean;
}

export const WHITE_PRESET: CleanupOptions = {
  rotate: 0,
  brightness: 1.15,
  contrast: 1.08,
  autoWhiteBalance: true,
};

export const NEAR_WHITE_PRESET: CleanupOptions = {
  rotate: 0,
  brightness: 1.06,
  contrast: 1.03,
  autoWhiteBalance: true,
};

export const ORIGINAL_PRESET: CleanupOptions = {
  rotate: 0,
  brightness: 1,
  contrast: 1,
  autoWhiteBalance: false,
};

/** Neutral target for the measured white patch (0–255). Deliberately
 *  just under pure white so the background reads white without
 *  clipping the item's own bright detail. */
const WB_TARGET = 235;
/** Per-channel gains are clamped so a photo with almost no near-white
 *  pixels (e.g. a dark card filling the frame) can never be pushed
 *  into a wild cast. */
const WB_GAIN_MIN = 0.8;
const WB_GAIN_MAX = 1.45;
/** Above this value, highlights are compressed instead of clipped. */
const WB_SHOULDER = 235;
const WB_SHOULDER_SLOPE = 0.4;

async function loadBitmap(url: string): Promise<ImageBitmap> {
  const res = await fetch(url);
  const blob = await res.blob();
  return createImageBitmap(blob);
}

function median(values: number[]): number {
  if (values.length === 0) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Median RGB of the photo's near-white pixels — the background, in
 *  practice. Bright (luminance > 200) and nearly unsaturated
 *  (max − min < 30) pixels only, sampled on a stride for speed.
 *  Returns null when there are too few to trust (under 50). */
function measureWhitePatch(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): [number, number, number] | null {
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  const stride = 4; // sample every 4th pixel in each direction
  for (let y = 0; y < height; y += stride) {
    for (let x = 0; x < width; x += stride) {
      const i = (y * width + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const lum = (r + g + b) / 3;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      if (lum > 200 && sat < 30) {
        rs.push(r);
        gs.push(g);
        bs.push(b);
      }
    }
  }
  if (rs.length < 50) return null;
  return [median(rs), median(gs), median(bs)];
}

/** Auto white balance, in the spirit of Google Photos enhance:
 *  neutralise the measured white patch, protect highlights with a
 *  soft shoulder, then a gentle luminance-only levels pass so hues
 *  stay honest. Runs in place on the canvas and no-ops when the
 *  photo has no usable white patch. */
function applyAutoWhiteBalance(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): void {
  const image = ctx.getImageData(0, 0, width, height);
  const data = image.data;
  const patch = measureWhitePatch(data, width, height);
  if (!patch) return;
  const gains = patch.map((c) =>
    Math.min(WB_GAIN_MAX, Math.max(WB_GAIN_MIN, WB_TARGET / Math.max(c, 1))),
  );

  // Luminance percentiles for the gentle levels pass (sampled).
  const lums: number[] = [];
  for (let i = 0; i < data.length; i += 16) {
    lums.push((data[i] + data[i + 1] + data[i + 2]) / 3);
  }
  lums.sort((a, b) => a - b);
  const lo = lums[Math.floor(lums.length * 0.005)] ?? 0;
  const hi = lums[Math.floor(lums.length * 0.995)] ?? 255;
  const span = hi - lo;

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i] * gains[0];
    let g = data[i + 1] * gains[1];
    let b = data[i + 2] * gains[2];
    // Soft highlight shoulder: compress instead of clipping.
    if (r > WB_SHOULDER) r = WB_SHOULDER + (r - WB_SHOULDER) * WB_SHOULDER_SLOPE;
    if (g > WB_SHOULDER) g = WB_SHOULDER + (g - WB_SHOULDER) * WB_SHOULDER_SLOPE;
    if (b > WB_SHOULDER) b = WB_SHOULDER + (b - WB_SHOULDER) * WB_SHOULDER_SLOPE;
    // Gentle levels on luminance only, stretch ratio clamped so the
    // pass can never push the image hard.
    if (span > 10) {
      const lum = (r + g + b) / 3;
      if (lum > 1) {
        const lnew = Math.min(255, Math.max(0, ((lum - lo) * 244) / span + 4));
        const ratio = Math.min(1.1, Math.max(0.92, lnew / lum));
        r *= ratio;
        g *= ratio;
        b *= ratio;
      }
    }
    data[i] = Math.min(255, Math.max(0, r));
    data[i + 1] = Math.min(255, Math.max(0, g));
    data[i + 2] = Math.min(255, Math.max(0, b));
  }
  ctx.putImageData(image, 0, 0);
}

/** Apply the cleanup to a photo URL and return a JPEG blob (1600px max). */
export async function applyCleanup(url: string, opts: CleanupOptions): Promise<Blob> {
  const bitmap = await loadBitmap(url);
  const rotated = opts.rotate === 90 || opts.rotate === 270;
  const w = rotated ? bitmap.height : bitmap.width;
  const h = rotated ? bitmap.width : bitmap.height;
  // Aspect ratio is always kept - no crop of any kind. The whole frame
  // is drawn (1600px max on the long side); see the header comment
  // for why the margin is the shooter's framing, not a crop.
  const scale = Math.min(1, 1600 / Math.max(w, h));
  const outW = Math.round(w * scale);
  const outH = Math.round(h * scale);

  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not available");
  ctx.filter = `brightness(${opts.brightness}) contrast(${opts.contrast})`;
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate((opts.rotate * Math.PI) / 180);
  ctx.drawImage(bitmap, -outW / 2, -outH / 2, outW, outH);
  bitmap.close();
  // Reset the filter before the pixel pass so it is not applied twice.
  ctx.filter = "none";
  if (opts.autoWhiteBalance) applyAutoWhiteBalance(ctx, outW, outH);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
  if (!blob) throw new Error("Could not export cleaned photo");
  return blob;
}
