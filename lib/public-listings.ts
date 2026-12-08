// Public storefront data layer.
//
// This is the single source of truth for what the public Nice Find site
// shows. It is deliberately separate from the private inventory app:
// nothing here exposes cost, supplier, or any private field — only what a
// shopper should see (title, photos, price, condition, where to buy it).
//
// ---------------------------------------------------------------------------
// TODAY — static sample data (no eBay keys yet)
// ---------------------------------------------------------------------------
// The listings below are Mitch's real Dec 2026 Facebook Marketplace
// listings, plus two items that are not listed anywhere yet ("coming-soon").
// They are written out by hand here so the storefront can be built and
// reviewed with zero live calls. Their platform URLs are the real ones.
//
// ---------------------------------------------------------------------------
// NEXT — the eBay swap (once Mitch's developer account is approved)
// ---------------------------------------------------------------------------
// 1. Set EBAY_CLIENT_ID / EBAY_CLIENT_SECRET / EBAY_SELLER_USERNAME in
//    Vercel env vars (production keyset, EBAY_MARKETPLACE_ID=EBAY_AU).
// 2. `lib/ebay-public.ts` has `fetchEbayListings()` ready to go: it calls
//    the Browse API (`GET /buy/browse/v1/item_summary/search?seller=…`)
//    server-side with a client-credentials app token, caches for an hour,
//    and maps each eBay itemSummary onto a PublicListing (photo URLs come
//    from eBay, price from eBay, link is the eBay item URL).
// 3. Swap the body of `getPublicListings()` below to merge that result
//    with the Marketplace/Depop rows (read from Supabase `items`, public
//    fields only) — the page components do not change, they only ever see
//    PublicListing[]. Sold eBay items simply stop appearing in the search
//    results, so they drop off the shop automatically; Marketplace/Depop
//    rows carry their own `status: "sold"` and render as sold, never
//    buyable.
// ---------------------------------------------------------------------------

export type PublicPlatform = "eBay" | "Marketplace" | "Depop";

export type PublicStatus =
  | "available" // listed somewhere, buyable via the platform link
  | "coming-soon" // in stock, not listed anywhere yet — no buy link
  | "sold"; // sold — shown as sold, never buyable

export interface PublicListing {
  slug: string;
  title: string;
  /** One-line hook shown on the card. */
  tagline: string;
  description: string;
  /** Short factual bullets (what's in the box / set). */
  details: string[];
  category: "Diecast" | "80s/90s Toys" | "80s/90s Books" | "Pokémon Cards" | "Tazos/Pogs" | "Other Vintage";
  /** Display era, e.g. "1985" or "2020". */
  era: string;
  /** Decade bucket used by the Shop All filter. */
  decade: "1980s" | "1990s" | "2000s" | "2020s" | "Modern";
  brand: string;
  condition: string;
  /** Asking price in AUD. */
  price: number;
  status: PublicStatus;
  platform: PublicPlatform | null;
  /** Real link out to the listing. Null when there is nothing to buy yet. */
  platformUrl: string | null;
  /** When it was listed, YYYY-MM-DD, or "" if not listed. */
  listedDate: string;
  pickup: string;
  /** Public photo URLs, first is the hero. Empty until real photos are wired in. */
  photos: string[];
  /** True when this is a bundle / set rather than a single item. */
  isBundle: boolean;
}

export const PUBLIC_LISTINGS: PublicListing[] = [
  {
    slug: "oz-wheels-fsd-bundle-8-cars",
    title: "Oz Wheels FSD diecast bundle — 8 carded cars",
    tagline: "The complete Series 3 set of 6, plus two more.",
    description:
      "Eight carded Oz Wheels FSD diecast cars, sold as one bundle. The complete Series 3 set of six, plus a green Series 2 HK GTS Monaro and a second black HJ One Tonner. All in clear protector cases with mint cards.",
    details: [
      "Series 3 set of 6: Interceptor 1/6, FJ Wagon 2/6, Max's Panel Van 3/6, BF Typhoon 4/6, HG Monaro 5/6, HJ One Tonner 6/6",
      "Series 2 HK GTS Monaro (green, 4/6)",
      "Second black HJ One Tonner (duplicate)",
      "All in clear protector cases, mint cards",
    ],
    category: "Diecast",
    era: "2020s",
    decade: "2020s",
    brand: "Oz Wheels",
    condition: "Mint cards, in clear protector cases",
    price: 160,
    status: "available",
    platform: "Marketplace",
    platformUrl: "https://www.facebook.com/marketplace/item/1846260016416084",
    listedDate: "2026-12-08",
    pickup: "Mile End or Adelaide City",
    photos: [],
    isBundle: true,
  },
  {
    slug: "hot-wheels-premium-vintage-oil-5-car-set",
    title: "Hot Wheels Premium Vintage Oil 5-car set (2020)",
    tagline: "Five oil-brand legends, cards unopened in the box.",
    description:
      "Hot Wheels Premium Pop Culture Vintage Oil 5-car box set (2020, GRM16). Complete with box, cards unopened. The box has minor wear — the cars inside are untouched.",
    details: [
      "1937 Haulin' Gas — Lion Head, 1/5",
      "'83 Chevy Silverado — Gulf, 2/5",
      "'78 Dodge Little Red Express — Shell, 3/5",
      "'63 Studebaker Champ — Valvoline, 4/5",
      "'38 Dodge Airflow — Agip, 5/5",
      "Complete box set, cards unopened",
    ],
    category: "Diecast",
    era: "2020",
    decade: "2020s",
    brand: "Hot Wheels",
    condition: "Complete with box, cards unopened, box with minor wear",
    price: 80,
    status: "available",
    platform: "Marketplace",
    platformUrl: "https://www.facebook.com/marketplace/item/2106502346719368",
    listedDate: "2026-12-08",
    pickup: "Mile End or Adelaide City",
    photos: [],
    isBundle: true,
  },
  {
    slug: "hot-wheels-streets-of-japan-6-pack",
    title: "Hot Wheels Silver Series Streets of Japan 6-pack (2024)",
    tagline: "Six Japanese icons, complete in the box.",
    description:
      "Hot Wheels Silver Series Streets of Japan 6-pack (2024, JLB23). Complete in the box — six Japanese cars, from the Patrol Custom to the '98 Altezza.",
    details: [
      "Nissan Patrol Custom",
      "Mitsubishi Pajero Evolution",
      "Datsun Fairlady 2000",
      "'95 Mazda RX-7 Drift",
      "Honda Civic Si",
      "'98 Toyota Altezza",
      "Complete in the box",
    ],
    category: "Diecast",
    era: "2024",
    decade: "2020s",
    brand: "Hot Wheels",
    condition: "Complete in the box",
    price: 28,
    status: "available",
    platform: "Marketplace",
    platformUrl: "https://www.facebook.com/marketplace/item/1740667740973089",
    listedDate: "2026-12-08",
    pickup: "Mile End or Adelaide City",
    photos: [],
    isBundle: true,
  },
  {
    slug: "eaglemoss-james-bond-db5-goldfinger",
    title: "Eaglemoss James Bond Car Collection No. 1 — Aston Martin DB5, Goldfinger",
    tagline: "The Goldfinger DB5, 1:43, in its display case.",
    description:
      "Eaglemoss James Bond Car Collection No. 1 — the Aston Martin DB5 from Goldfinger, 1:43 scale, 2006. In its display case with the diorama base. Car and case in great condition; no magazine.",
    details: [
      "1:43 scale, 2006",
      "Display case with diorama base included",
      "Car and case in great condition",
      "No magazine",
    ],
    category: "Diecast",
    era: "2006",
    decade: "2000s",
    brand: "Eaglemoss",
    condition: "Great condition, in display case, no magazine",
    price: 25,
    status: "available",
    platform: "Marketplace",
    platformUrl: "https://www.facebook.com/marketplace/item/1484918163853629",
    listedDate: "2026-12-08",
    pickup: "Mile End or Adelaide City",
    photos: [],
    isBundle: false,
  },
  {
    slug: "jada-back-to-the-future-delorean-1-32",
    title: "Jada Hollywood Rides Back to the Future Part III Time Machine DeLorean, 1:32",
    tagline: "The Part III Time Machine, in its window box.",
    description:
      "Jada Hollywood Rides Back to the Future Part III Time Machine DeLorean, 1:32 scale (item 32290). In its original window box.",
    details: [
      "1:32 scale (item 32290)",
      "Back to the Future Part III Time Machine",
      "Original window box",
    ],
    category: "Diecast",
    era: "Modern",
    decade: "Modern",
    brand: "Jada",
    condition: "In original window box",
    price: 25,
    status: "available",
    platform: "Marketplace",
    platformUrl: "https://www.facebook.com/marketplace/item/1463794685813946",
    listedDate: "2026-12-08",
    pickup: "Mile End or Adelaide City",
    photos: [],
    isBundle: false,
  },
  {
    slug: "jada-godzilla-nissan-gt-r-1-32",
    title: "Jada Hollywood Rides Godzilla 2009 Nissan GT-R (R35) Ben Sopra, 1:32",
    tagline: "The Godzilla GT-R, in its window box.",
    description:
      "Jada Hollywood Rides Godzilla 2009 Nissan GT-R (R35) Ben Sopra, 1:32 scale (SKU JAD35295). In its original window box.",
    details: [
      "1:32 scale (SKU JAD35295)",
      "2009 Nissan GT-R (R35) Ben Sopra",
      "Original window box",
    ],
    category: "Diecast",
    era: "Modern",
    decade: "Modern",
    brand: "Jada",
    condition: "In original window box",
    price: 20,
    status: "available",
    platform: "Marketplace",
    platformUrl: "https://www.facebook.com/marketplace/item/2586677298512153",
    listedDate: "2026-12-08",
    pickup: "Mile End or Adelaide City",
    photos: [],
    isBundle: false,
  },
  {
    slug: "vintage-ice-busters-sno-cone-maker-1985",
    title: "Vintage ICE-BUSTERS Sno-Cone Maker (1985 Lanard Toys)",
    tagline: "A rare 80s Ghostbusters-craze knockoff. Coming soon.",
    description:
      "Vintage ICE-BUSTERS sno-cone machine maker, 1985 Lanard Toys. A rare 80s Ghostbusters-craze knockoff. Not listed anywhere yet — this one is coming soon.",
    details: [
      "1985 Lanard Toys",
      "Check for box, bowls, red shovel and instructions",
    ],
    category: "80s/90s Toys",
    era: "1985",
    decade: "1980s",
    brand: "Lanard Toys",
    condition: "Used (like new)",
    price: 50,
    status: "coming-soon",
    platform: null,
    platformUrl: null,
    listedDate: "",
    pickup: "Adelaide",
    photos: [],
    isBundle: false,
  },
  {
    slug: "vintage-coca-cola-yo-yo-lot",
    title: "Yo Yo Lot — 5 Vintage Coca-Cola Yo Yos",
    tagline: "Five vintage Coca-Cola yo-yos. Coming soon.",
    description:
      "Five vintage Coca-Cola toy yo-yos. Not listed anywhere yet — this one is coming soon.",
    details: ["5 x vintage Coca-Cola yo-yos"],
    category: "80s/90s Toys",
    era: "1980s–90s",
    decade: "1980s",
    brand: "Coca-Cola",
    condition: "Used (good)",
    price: 60,
    status: "coming-soon",
    platform: null,
    platformUrl: null,
    listedDate: "",
    pickup: "Adelaide",
    photos: [],
    isBundle: true,
  },
];

/** The public catalogue. Swap the body for the eBay merge (see header)
 *  once the developer account is approved — callers never change. */
export function getPublicListings(): PublicListing[] {
  return PUBLIC_LISTINGS;
}

export function getPublicListing(slug: string): PublicListing | undefined {
  return PUBLIC_LISTINGS.find((l) => l.slug === slug);
}

export function availableListings(): PublicListing[] {
  return PUBLIC_LISTINGS.filter((l) => l.status === "available");
}

export const PUBLIC_CATEGORIES: PublicListing["category"][] = [
  "Diecast",
  "80s/90s Toys",
  "80s/90s Books",
  "Pokémon Cards",
  "Tazos/Pogs",
  "Other Vintage",
];

export const PUBLIC_DECADES: PublicListing["decade"][] = [
  "1980s",
  "1990s",
  "2000s",
  "2020s",
  "Modern",
];

/** What the buy button says, by platform. No cart, no checkout — the
 *  sale always happens on the platform, never here. */
export function platformCta(platform: PublicPlatform): string {
  switch (platform) {
    case "eBay":
      return "View on eBay";
    case "Marketplace":
      return "View on Facebook Marketplace";
    case "Depop":
      return "View on Depop";
  }
}
