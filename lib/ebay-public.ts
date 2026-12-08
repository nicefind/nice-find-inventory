// Public storefront — eBay Browse API source (NOT LIVE YET).
//
// Server only. Never import this from client code.
//
// This is the swap-in for `lib/public-listings.ts` once Mitch's eBay
// developer account is approved. Nothing in the storefront calls it yet:
// `getPublicListings()` still returns the static sample data, and this
// file is only here so the swap is a small, already-written change.
//
// How it works:
// - Client-credentials app token (no buyer sign-in, no user token): the
//   public site only READS Mitch's live listings, it never buys anything.
// - `GET /buy/browse/v1/item_summary/search?seller=<username>` on
//   api.ebay.com, marketplace EBAY_AU, sorted by newly listed.
// - Cached for an hour (`revalidate = 3600` on the caller) so the site
//   never hammers eBay on every page load.
// - Each eBay itemSummary maps onto a PublicListing: photo URLs come from
//   eBay, price from eBay, the buy link is the eBay item URL. Sold items
//   simply stop appearing in the search, so they drop off the shop on
//   their own — nothing here ever shows a sold item as buyable.
//
// Setup needed (Mitch, in Vercel env vars, production keyset):
//   EBAY_CLIENT_ID, EBAY_CLIENT_SECRET — the production app keyset.
//   EBAY_SELLER_USERNAME — Mitch's eBay seller username.
//   EBAY_MARKETPLACE_ID=EBAY_AU (already the default).
//
// When that is set, the swap in `lib/public-listings.ts` is:
//   export async function getPublicListings(): Promise<PublicListing[]> {
//     const [ebay, local] = await Promise.all([
//     //   fetchEbayListings().catch(() => []),   // eBay first, fail soft
//     //   Promise.resolve(PUBLIC_LISTINGS),      // Marketplace / Depop rows
//     // ]);
//     // return [...ebay, ...local];
//   }
// …and the shop pages become async server components awaiting it. The
// card, detail and filter components do not change.

import type { PublicListing } from "./public-listings";

function ebayHost(): string {
  return "https://api.ebay.com";
}

/** True when the storefront has what it needs to read eBay listings. */
export function isEbayPublicConfigured(): boolean {
  return Boolean(
    process.env.EBAY_CLIENT_ID &&
      process.env.EBAY_CLIENT_SECRET &&
      process.env.EBAY_SELLER_USERNAME,
  );
}

let cachedAppToken: { token: string; expiresAt: number } | null = null;

/** Client-credentials token: read-only, app-level, no user involved. */
async function getAppToken(): Promise<string> {
  if (cachedAppToken && Date.now() < cachedAppToken.expiresAt - 60_000) {
    return cachedAppToken.token;
  }
  const id = process.env.EBAY_CLIENT_ID || "";
  const secret = process.env.EBAY_CLIENT_SECRET || "";
  const res = await fetch(`${ebayHost()}/identity/v1/oauth2/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: "Basic " + Buffer.from(`${id}:${secret}`).toString("base64"),
    },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      scope: "https://api.ebay.com/oauth/api_scope/buy.browse",
    }),
  });
  const data = (await res.json().catch(() => null)) as {
    access_token?: string;
    expires_in?: number;
  } | null;
  if (!res.ok || !data?.access_token) {
    throw new Error("eBay would not issue a read-only token. Check the production app keys.");
  }
  cachedAppToken = {
    token: data.access_token,
    expiresAt: Date.now() + (data.expires_in ?? 7200) * 1000,
  };
  return cachedAppToken.token;
}

interface EbayItemSummary {
  itemId?: string;
  title?: string;
  price?: { value?: string; currency?: string };
  image?: { imageUrl?: string };
  thumbnailImages?: { imageUrl?: string }[];
  itemWebUrl?: string;
  condition?: string;
  categories?: { categoryName?: string }[];
  itemCreationDate?: string;
}

/** Map one eBay search result onto the storefront's listing shape. */
export function mapEbayItem(item: EbayItemSummary): PublicListing | null {
  const url = item.itemWebUrl || "";
  const price = Number(item.price?.value || 0);
  if (!item.title || !url || !price) return null;
  const photos = [
    ...(item.image?.imageUrl ? [item.image.imageUrl] : []),
    ...(item.thumbnailImages || []).map((t) => t.imageUrl).filter(Boolean) as string[],
  ];
  const slug = `ebay-${(item.itemId || url).replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase()}`;
  return {
    slug,
    title: item.title,
    tagline: "Listed on eBay.",
    description: item.title,
    details: [],
    category: "Other Vintage",
    era: "Modern",
    decade: "Modern",
    brand: "",
    condition: item.condition || "See eBay listing",
    price,
    status: "available",
    platform: "eBay",
    platformUrl: url,
    listedDate: item.itemCreationDate ? item.itemCreationDate.slice(0, 10) : "",
    pickup: "Adelaide",
    photos,
    isBundle: false,
    active: true,
  };
}

/** Mitch's live eBay listings, newest first. Throws a plain-English
 *  error when the keys are not set — callers should fail soft to the
 *  static listings rather than taking the shop down. */
export async function fetchEbayListings(limit = 100): Promise<PublicListing[]> {
  if (!isEbayPublicConfigured()) {
    throw new Error(
      "eBay public feed is not configured yet. Set EBAY_CLIENT_ID, EBAY_CLIENT_SECRET and EBAY_SELLER_USERNAME in Vercel env vars (production keyset) once the developer account is approved.",
    );
  }
  const seller = encodeURIComponent(process.env.EBAY_SELLER_USERNAME || "");
  const marketplace = process.env.EBAY_MARKETPLACE_ID || "EBAY_AU";
  const res = await fetch(
    `${ebayHost()}/buy/browse/v1/item_summary/search?seller=${seller}&limit=${limit}&sort=newlyListed`,
    {
      headers: {
        Authorization: `Bearer ${await getAppToken()}`,
        "X-EBAY-C-MARKETPLACE-ID": marketplace,
      },
      // Cache at the fetch level too; the page revalidates hourly.
      next: { revalidate: 3600 },
    },
  );
  const data = (await res.json().catch(() => null)) as {
    itemSummaries?: EbayItemSummary[];
  } | null;
  if (!res.ok) {
    throw new Error(`eBay Browse API said no (HTTP ${res.status}).`);
  }
  return (data?.itemSummaries || [])
    .map(mapEbayItem)
    .filter((l): l is PublicListing => l !== null);
}
