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
 * Framing rule (12 Dec 2026, Mitch): crop the actual photo pixels
 * to a frame that follows the item's shape with an even margin —
 * never pad with added white, never a forced square. After white
 * balance, the item is located against the measured white
 * background (saturated or much darker pixels), and the frame is
 * cropped to that box plus an even margin so the item occupies
 * roughly 78% of the frame in its binding dimension: white space
 * around it, but the item is the subject. Crop only — if the
 * margin would run past the photo's edge the frame simply stops
 * there (the item sits a little larger on that side) rather than
 * inventing pixels. When detection is not trustworthy — no white
 * patch, the "item" covers nearly the whole frame (clutter, a hand
 * holding a card), or the box is implausibly small — the whole
 * frame is kept unchanged. Shoot on plain white, wider than you
 * think: cropping can only take space away, never add it.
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

/** Item occupancy target in the binding dimension after cropping:
 *  enough white space that the item does not fill the frame, tight
 *  enough that it is clearly the subject. */
const CROP_ITEM_FRACTION = 0.78;
/** A pixel counts as item when it is clearly coloured (background
 *  white is near-neutral after white balance) or much darker than
 *  the measured white patch (dark neutral parts: bases, tyres,
 *  black card print). Soft shadows fall between the two and are
 *  mostly excluded; a hard shadow may widen the box slightly,
 *  which only grounds the item. */
const CROP_SAT_THRESHOLD = 28;
const CROP_DARK_DROP = 70;

interface CropBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Locate the item against the white background and return the
 *  crop box: item bounding box plus an even margin, clamped to the
 *  photo's edges (crop only, never pad). Returns null — keep the
 *  whole frame — when detection is not trustworthy: no white
 *  patch, the box covers >92% of the frame (clutter/hand-held
 *  shots, where "item" is really everything), or the box is
 *  implausibly small (pale item the mask mostly missed). */
function findItemCrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): CropBox | null {
  const data = ctx.getImageData(0, 0, width, height).data;
  const patch = measureWhitePatch(data, width, height);
  if (!patch) return null;
  const patchLum = (patch[0] + patch[1] + patch[2]) / 3;
  const darkBelow = patchLum - CROP_DARK_DROP;

  // Row/column projections of item pixels. A row or column only
  // counts when at least 1% of it is item, so horizon lines, soft
  // shadow gradients and JPEG artefacts at the edges cannot
  // stretch the box. (A thin part — a sword tip — may fall under
  // 1% in its outermost columns; the margin added below covers it.)
  const colCount = new Int32Array(width);
  const rowCount = new Int32Array(height);
  for (let y = 0; y < height; y++) {
    let rowTotal = 0;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      if (sat > CROP_SAT_THRESHOLD || (r + g + b) / 3 < darkBelow) {
        colCount[x]++;
        rowTotal++;
      }
    }
    rowCount[y] = rowTotal;
  }
  const minCol = Math.max(3, Math.round(height * 0.01));
  const minRow = Math.max(3, Math.round(width * 0.01));
  let left = -1;
  let right = -1;
  let top = -1;
  let bottom = -1;
  for (let x = 0; x < width; x++) {
    if (colCount[x] >= minCol) {
      if (left < 0) left = x;
      right = x;
    }
  }
  for (let y = 0; y < height; y++) {
    if (rowCount[y] >= minRow) {
      if (top < 0) top = y;
      bottom = y;
    }
  }
  if (left < 0 || top < 0) return null;

  const itemW = right - left + 1;
  const itemH = bottom - top + 1;
  // Guardrails: near-whole-frame means clutter, not an item on
  // white; a sliver means the mask missed most of a pale item.
  if (itemW * itemH > width * height * 0.92) return null;
  if (itemW < width * 0.08 || itemH < height * 0.08) return null;
  // Item mask reaching both opposite edges is background clutter
  // spanning the shot (table edge, cloth, other stock), not one
  // item on white — and a genuine edge-to-edge item has nothing
  // to crop anyway.
  if ((left <= 2 && right >= width - 3) || (top <= 2 && bottom >= height - 3)) {
    return null;
  }

  // Even margin on every side, sized so the item occupies
  // CROP_ITEM_FRACTION of the frame in its binding dimension.
  const margin =
    (Math.max(itemW, itemH) * (1 / CROP_ITEM_FRACTION - 1)) / 2;
  const cropW = Math.min(width, Math.round(itemW + margin * 2));
  const cropH = Math.min(height, Math.round(itemH + margin * 2));
  // Centred on the item, clamped inside the photo — never padded.
  const cx = left + itemW / 2;
  const cy = top + itemH / 2;
  const x = Math.round(Math.min(Math.max(cx - cropW / 2, 0), width - cropW));
  const y = Math.round(Math.min(Math.max(cy - cropH / 2, 0), height - cropH));
  // Nothing worth taking off: keep the frame as shot.
  if (cropW >= width * 0.98 && cropH >= height * 0.98) return null;
  return { x, y, width: cropW, height: cropH };
}

/** Apply the cleanup to a photo URL and return a JPEG blob (1600px max). */
export async function applyCleanup(url: string, opts: CleanupOptions): Promise<Blob> {
  const bitmap = await loadBitmap(url);
  const rotated = opts.rotate === 90 || opts.rotate === 270;
  const w = rotated ? bitmap.height : bitmap.width;
  const h = rotated ? bitmap.width : bitmap.height;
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
  if (opts.autoWhiteBalance) {
    applyAutoWhiteBalance(ctx, outW, outH);
    // Crop the actual pixels to the item's shape plus an even
    // margin (see the framing rule in the header). The original
    // preset skips this too — that photo is left exactly as shot.
    const crop = findItemCrop(ctx, outW, outH);
    if (crop) {
      const cropped = document.createElement("canvas");
      cropped.width = crop.width;
      cropped.height = crop.height;
      const cctx = cropped.getContext("2d");
      if (!cctx) throw new Error("Canvas not available");
      cctx.drawImage(
        canvas,
        crop.x,
        crop.y,
        crop.width,
        crop.height,
        0,
        0,
        crop.width,
        crop.height,
      );
      const blob = await new Promise<Blob | null>((resolve) =>
        cropped.toBlob(resolve, "image/jpeg", 0.88),
      );
      if (!blob) throw new Error("Could not export cleaned photo");
      return blob;
    }
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
  if (!blob) throw new Error("Could not export cleaned photo");
  return blob;
}
