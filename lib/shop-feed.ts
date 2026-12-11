// Public shop feed — live Workbench items merged with the static catalogue.
//
// SERVER ONLY: import this from server components (app/shop/*), never from
// a client component. It reads Supabase `items` with the anon key, selecting
// ONLY public fields — cost, sold_price, price_notes, source and
// pickup_location are never selected, so they can never reach a shopper.
//
// What makes an item appear in the shop:
//   - platforms.eBay.status === "Listed" with a platforms.eBay.url, or
//     platforms.Depop.status === "Listed" with a platforms.Depop.url
//     (Mitch marks it Listed in Workbench and pastes the listing link), and
//   - asking_price > 0, and
//   - the item itself is not Sold.
// Sold items (item status "Sold") drop off entirely. Marketplace-only
// items never appear — the shop is for buy-online items only. An item
// listed on both eBay and Depop shows once, linking to eBay.
//
// The static entries in lib/public-listings.ts (test products, coming-soon
// items) are merged in underneath, so the shop is never empty. If Supabase
// is unreachable or returns nothing, the shop renders the static entries
// alone. A live item replaces a static entry with the same title, so a
// coming-soon item that later gets listed never shows twice.
//
// Freshness: the shop pages set `revalidate = 300`, so a newly Listed item
// appears within about five minutes (first visit after the window).

import { getSupabase } from "./supabase";
import {
  getPublicListings,
  type PublicListing,
  type PublicPlatform,
} from "./public-listings";

/** Public fields only. Adding a column here puts it on the public site. */
const PUBLIC_COLUMNS =
  "id,title,description,category,era_brand,condition,asking_price,photos,platforms,status,created_at";

interface ItemRow {
  id: string;
  title: string | null;
  description: string | null;
  category: string | null;
  era_brand: string | null;
  condition: string | null;
  asking_price: number | null;
  photos: unknown;
  platforms: Record<
    string,
    { status?: string; listedDate?: string; url?: string } | undefined
  > | null;
  status: string | null;
  created_at: string | null;
}

const CATEGORIES: PublicListing["category"][] = [
  "Diecast",
  "80s/90s Toys",
  "80s/90s Books",
  "Pokémon Cards",
  "Tazos/Pogs",
  "Other Vintage",
];

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
}

function decadeFor(eraBrand: string, title: string): PublicListing["decade"] {
  const text = `${eraBrand} ${title}`;
  const year = text.match(/\b(19\d{2}|20\d{2})\b/);
  if (year) {
    const y = Number(year[1]);
    if (y < 1970) return "1960s";
    if (y < 1980) return "1970s";
    if (y < 1990) return "1980s";
    if (y < 2000) return "1990s";
    if (y < 2010) return "2000s";
    if (y < 2020) return "Modern";
    return "2020s";
  }
  if (/\b80s\b/i.test(text)) return "1980s";
  if (/\b90s\b/i.test(text)) return "1990s";
  if (/\b70s\b/i.test(text)) return "1970s";
  if (/\b60s\b/i.test(text)) return "1960s";
  return "Modern";
}

function eraFor(eraBrand: string, title: string): string {
  const year = `${eraBrand} ${title}`.match(/\b(19\d{2}|20\d{2})\b/);
  if (year) return year[1];
  return eraBrand.trim() || "Vintage";
}

function brandFor(eraBrand: string): string {
  const brand = eraBrand.replace(/\b(19\d{2}|20\d{2})\b/g, "").trim();
  return brand || "Nice Find";
}

function taglineFor(row: ItemRow): string {
  const first = (row.description || "")
    .split(/\n|(?<=[.!?])\s/)[0]
    .trim();
  if (first) return first.length > 90 ? `${first.slice(0, 87)}…` : first;
  return (row.condition || row.era_brand || "").trim();
}

/** Map one Workbench row to a shop listing, or null if it should not show. */
function toPublicListing(row: ItemRow): PublicListing | null {
  if (!row.title?.trim()) return null;
  if (row.status === "Sold") return null;
  const price = Number(row.asking_price ?? 0);
  if (price <= 0) return null;

  const platforms = row.platforms || {};
  // eBay wins when an item is listed on both — one card, one buy link.
  let platform: PublicPlatform | null = null;
  let platformUrl = "";
  let listedDate = "";
  for (const name of ["eBay", "Depop"] as const) {
    const info = platforms[name];
    if (info?.status === "Listed" && info.url?.startsWith("http")) {
      platform = name;
      platformUrl = info.url;
      listedDate = info.listedDate || "";
      break;
    }
  }
  if (!platform) return null;
  if (!listedDate && row.created_at) listedDate = row.created_at.slice(0, 10);

  const eraBrand = row.era_brand || "";
  const photos = (Array.isArray(row.photos) ? row.photos : []).filter(
    (u): u is string => typeof u === "string" && u.startsWith("http"),
  );
  const details = [row.condition?.trim(), eraBrand.trim()].filter(
    (d): d is string => Boolean(d),
  );

  return {
    slug: `${slugify(row.title)}-${row.id.slice(0, 8)}`,
    title: row.title.trim(),
    tagline: taglineFor(row),
    description: (row.description || "").trim() || row.title.trim(),
    details,
    // Workbench has one category the shop does not ("Watches & Jewellery");
    // anything unrecognised lands in Other Vintage rather than breaking.
    category: CATEGORIES.includes(row.category as PublicListing["category"])
      ? (row.category as PublicListing["category"])
      : "Other Vintage",
    era: eraFor(eraBrand, row.title),
    decade: decadeFor(eraBrand, row.title),
    brand: brandFor(eraBrand),
    condition: (row.condition || "").trim(),
    price,
    status: "available",
    platform,
    platformUrl,
    listedDate,
    pickup: "Postage available",
    photos,
    isBundle: /\b(bundle|lot)\b/i.test(row.title),
    active: true,
  };
}

async function fetchLiveListings(): Promise<PublicListing[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const { data, error } = await supabase
      .from("items")
      .select(PUBLIC_COLUMNS)
      .neq("status", "Sold")
      .order("created_at", { ascending: false })
      .limit(500)
      .abortSignal(controller.signal);
    if (error || !data) return [];
    return (data as unknown as ItemRow[])
      .map(toPublicListing)
      .filter((l): l is PublicListing => l !== null)
      .sort((a, b) => b.listedDate.localeCompare(a.listedDate));
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/** The shop catalogue: live Listed eBay/Depop items first (newest first),
 *  then the static test/coming-soon entries. Never throws, never empty
 *  while static entries exist. */
export async function getShopListings(): Promise<PublicListing[]> {
  const live = await fetchLiveListings();
  const liveTitles = new Set(live.map((l) => l.title.toLowerCase()));
  const statics = getPublicListings().filter(
    (l) => !liveTitles.has(l.title.toLowerCase()),
  );
  return [...live, ...statics];
}

export async function getShopListing(
  slug: string,
): Promise<PublicListing | undefined> {
  const listings = await getShopListings();
  return listings.find((l) => l.slug === slug);
}
