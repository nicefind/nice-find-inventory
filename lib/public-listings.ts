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
  /** Decade bucket used by the shop filter. */
  decade: "1960s" | "1970s" | "1980s" | "1990s" | "2000s" | "2020s" | "Modern";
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
  /** False hides the listing from the shop entirely. The record stays
   *  in this file (photos and all) so it can come back by flipping
   *  this to true. */
  active: boolean;
  /** True marks a test product. Test products show a TEST badge on
   *  their card and detail page. */
  test?: boolean;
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
    photos: [
      "https://imfevpschesjclannqzp.supabase.co/storage/v1/object/public/item-photos/86b0b47d-c15a-4459-800e-b853114bdfbd/1796739389297-00-group-shot.jpg",
      "https://imfevpschesjclannqzp.supabase.co/storage/v1/object/public/item-photos/86b0b47d-c15a-4459-800e-b853114bdfbd/1796739389298-01-interceptor.jpg",
      "https://imfevpschesjclannqzp.supabase.co/storage/v1/object/public/item-photos/86b0b47d-c15a-4459-800e-b853114bdfbd/1796739389299-02-fj-wagon.jpg",
      "https://imfevpschesjclannqzp.supabase.co/storage/v1/object/public/item-photos/86b0b47d-c15a-4459-800e-b853114bdfbd/1796739389300-03-panel-van.jpg",
      "https://imfevpschesjclannqzp.supabase.co/storage/v1/object/public/item-photos/86b0b47d-c15a-4459-800e-b853114bdfbd/1796739389301-04-bf-typhoon.jpg",
      "https://imfevpschesjclannqzp.supabase.co/storage/v1/object/public/item-photos/86b0b47d-c15a-4459-800e-b853114bdfbd/1796739389302-05-hg-monaro.jpg",
      "https://imfevpschesjclannqzp.supabase.co/storage/v1/object/public/item-photos/86b0b47d-c15a-4459-800e-b853114bdfbd/1796739389303-06-hj-one-tonner.jpg",
      "https://imfevpschesjclannqzp.supabase.co/storage/v1/object/public/item-photos/86b0b47d-c15a-4459-800e-b853114bdfbd/1796739389304-07-hk-gts-monaro.jpg",
    ],
    isBundle: true,
    active: false,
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
    photos: [
      "https://imfevpschesjclannqzp.supabase.co/storage/v1/object/public/item-photos/1c8bdad0-89c4-4f55-ad04-592212405002/1796739389305-01-box-front.jpg",
      "https://imfevpschesjclannqzp.supabase.co/storage/v1/object/public/item-photos/1c8bdad0-89c4-4f55-ad04-592212405002/1796739389306-02-haulin-gas-lion-head.jpg",
      "https://imfevpschesjclannqzp.supabase.co/storage/v1/object/public/item-photos/1c8bdad0-89c4-4f55-ad04-592212405002/1796739389307-03-silverado-gulf.jpg",
      "https://imfevpschesjclannqzp.supabase.co/storage/v1/object/public/item-photos/1c8bdad0-89c4-4f55-ad04-592212405002/1796739389308-04-little-red-express-shell.jpg",
      "https://imfevpschesjclannqzp.supabase.co/storage/v1/object/public/item-photos/1c8bdad0-89c4-4f55-ad04-592212405002/1796739389309-05-studebaker-valvoline.jpg",
      "https://imfevpschesjclannqzp.supabase.co/storage/v1/object/public/item-photos/1c8bdad0-89c4-4f55-ad04-592212405002/1796739389310-06-airflow-agip.jpg",
      "https://imfevpschesjclannqzp.supabase.co/storage/v1/object/public/item-photos/1c8bdad0-89c4-4f55-ad04-592212405002/1796739389311-07-box-back.jpg",
    ],
    isBundle: true,
    active: false,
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
    photos: [
      "https://imfevpschesjclannqzp.supabase.co/storage/v1/object/public/item-photos/71dd4d68-97eb-41f0-8ae7-693332380148/1796739389312-01-box-front.jpg",
      "https://imfevpschesjclannqzp.supabase.co/storage/v1/object/public/item-photos/71dd4d68-97eb-41f0-8ae7-693332380148/1796739389313-02-open-tray.jpg",
      "https://imfevpschesjclannqzp.supabase.co/storage/v1/object/public/item-photos/71dd4d68-97eb-41f0-8ae7-693332380148/1796739389314-03-box-back.jpg",
    ],
    isBundle: true,
    active: false,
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
    photos: [
      "https://imfevpschesjclannqzp.supabase.co/storage/v1/object/public/item-photos/4f75f315-d1e9-46d1-88ad-b5371100a03c/1796739389315-01-case-front.jpg",
      "https://imfevpschesjclannqzp.supabase.co/storage/v1/object/public/item-photos/4f75f315-d1e9-46d1-88ad-b5371100a03c/1796739389316-02-case-three-quarter.jpg",
      "https://imfevpschesjclannqzp.supabase.co/storage/v1/object/public/item-photos/4f75f315-d1e9-46d1-88ad-b5371100a03c/1796739389317-03-case-back.jpg",
    ],
    isBundle: false,
    active: false,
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
    photos: [
      "https://imfevpschesjclannqzp.supabase.co/storage/v1/object/public/item-photos/e98d28c3-6d10-44ff-beb4-40d8402384b4/1796739389318-01-box-front.jpg",
      "https://imfevpschesjclannqzp.supabase.co/storage/v1/object/public/item-photos/e98d28c3-6d10-44ff-beb4-40d8402384b4/1796739389319-02-box-back.jpg",
    ],
    isBundle: false,
    active: false,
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
    photos: [
      "https://imfevpschesjclannqzp.supabase.co/storage/v1/object/public/item-photos/e965d0b7-0950-4e57-b51a-2294f73be0d5/1796739389320-01-box-front.jpg",
      "https://imfevpschesjclannqzp.supabase.co/storage/v1/object/public/item-photos/e965d0b7-0950-4e57-b51a-2294f73be0d5/1796739389321-02-box-back.jpg",
    ],
    isBundle: false,
    active: false,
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
    active: true,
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
    active: true,
  },

  // -----------------------------------------------------------------
  // TEST PRODUCTS — eBay / Depop, for Mitch to test the shop with.
  // No photos (they use the "Photo coming soon" tile). Buy links are
  // real platform search URLs, never invented item pages. Each carries
  // `test: true` and shows a TEST badge. Delete them, or flip `active`,
  // when real eBay/Depop listings replace them.
  // -----------------------------------------------------------------
  {
    slug: "motu-he-man-figure-loose-complete-1980s",
    title: "1980s MOTU He-Man figure, loose, complete",
    tagline: "The most powerful man in the universe — loose and complete.",
    description:
      "A loose, complete 1980s Masters of the Universe He-Man figure. Test product — buy it on eBay.",
    details: [
      "Loose, complete",
      "1980s Masters of the Universe (Mattel)",
      "Test product — buy on eBay",
    ],
    category: "80s/90s Toys",
    era: "1980s",
    decade: "1980s",
    brand: "Mattel",
    condition: "Loose, complete",
    price: 45,
    status: "available",
    platform: "eBay",
    platformUrl:
      "https://www.ebay.com.au/sch/i.html?_nkw=1980s+MOTU+He-Man+figure+loose+complete",
    listedDate: "",
    pickup: "Postage available",
    photos: [],
    isBundle: false,
    active: true,
    test: true,
  },
  {
    slug: "hot-wheels-redline-1968-custom-mustang",
    title: "Hot Wheels Redline 1968 Custom Mustang, loose",
    tagline: "A first-year Redline, loose and ready to display.",
    description:
      "A loose Hot Wheels Redline 1968 Custom Mustang. Test product — buy it on eBay.",
    details: [
      "1968 Custom Mustang",
      "Hot Wheels Redline, loose",
      "Test product — buy on eBay",
    ],
    category: "Diecast",
    era: "1968",
    decade: "1960s",
    brand: "Hot Wheels",
    condition: "Loose",
    price: 85,
    status: "available",
    platform: "eBay",
    platformUrl:
      "https://www.ebay.com.au/sch/i.html?_nkw=Hot+Wheels+Redline+1968+Custom+Mustang+loose",
    listedDate: "",
    pickup: "Postage available",
    photos: [],
    isBundle: false,
    active: true,
    test: true,
  },
  {
    slug: "tomica-datsun-240z-carded-vintage",
    title: "Carded vintage Tomica Datsun 240Z",
    tagline: "The 240Z on its original Tomica card.",
    description:
      "A carded vintage Tomica Datsun 240Z. Test product — buy it on eBay.",
    details: [
      "Carded vintage Tomica Datsun 240Z",
      "Test product — buy on eBay",
    ],
    category: "Diecast",
    era: "1980s",
    decade: "1980s",
    brand: "Tomica",
    condition: "Carded",
    price: 60,
    status: "available",
    platform: "eBay",
    platformUrl:
      "https://www.ebay.com.au/sch/i.html?_nkw=vintage+Tomica+Datsun+240Z+carded",
    listedDate: "",
    pickup: "Postage available",
    photos: [],
    isBundle: false,
    active: true,
    test: true,
  },
  {
    slug: "pokemon-base-set-charizard-played-1999",
    title: "1990s Pokémon Base Set Charizard, played",
    tagline: "The big one — played, priced to move.",
    description:
      "A played 1999 Pokémon Base Set Charizard. Test product, marked sold so the Sold state can be tested.",
    details: [
      "1999 Pokémon Base Set Charizard",
      "Played condition",
      "Test product — sold, for testing the Sold state",
    ],
    category: "Pokémon Cards",
    era: "1999",
    decade: "1990s",
    brand: "Pokémon",
    condition: "Played",
    price: 120,
    status: "sold",
    platform: "eBay",
    platformUrl:
      "https://www.ebay.com.au/sch/i.html?_nkw=1999+Pokemon+Base+Set+Charizard+played",
    listedDate: "",
    pickup: "Postage available",
    photos: [],
    isBundle: false,
    active: true,
    test: true,
  },
  {
    slug: "enid-blyton-famous-five-bundle-1980s",
    title: "Enid Blyton Famous Five 1980s bundle",
    tagline: "A bundle of 80s Famous Five adventures.",
    description:
      "An Enid Blyton Famous Five bundle of 1980s editions. Test product — buy it on eBay.",
    details: [
      "Enid Blyton Famous Five bundle",
      "1980s editions",
      "Test product — buy on eBay",
    ],
    category: "80s/90s Books",
    era: "1980s",
    decade: "1980s",
    brand: "Enid Blyton",
    condition: "Good, 1980s editions",
    price: 25,
    status: "available",
    platform: "eBay",
    platformUrl:
      "https://www.ebay.com.au/sch/i.html?_nkw=Enid+Blyton+Famous+Five+1980s+books+bundle",
    listedDate: "",
    pickup: "Postage available",
    photos: [],
    isBundle: true,
    active: true,
    test: true,
  },
  {
    slug: "transformers-optimus-prime-incomplete-1980s",
    title: "1980s Transformers Optimus Prime, incomplete",
    tagline: "The big red truck himself — incomplete, priced accordingly.",
    description:
      "A 1980s Transformers Optimus Prime, incomplete. Test product — buy it on Depop.",
    details: [
      "1980s Transformers Optimus Prime",
      "Incomplete",
      "Test product — buy on Depop",
    ],
    category: "80s/90s Toys",
    era: "1980s",
    decade: "1980s",
    brand: "Hasbro",
    condition: "Incomplete",
    price: 65,
    status: "available",
    platform: "Depop",
    platformUrl:
      "https://www.depop.com/search/?q=1980s+transformers+optimus+prime",
    listedDate: "",
    pickup: "Postage available",
    photos: [],
    isBundle: false,
    active: true,
    test: true,
  },
  {
    slug: "matchbox-superfast-lot-5-cars-1970s",
    title: "Matchbox Superfast 1970s lot of 5 cars",
    tagline: "Five Superfasts from the 70s, in one lot.",
    description:
      "A lot of five 1970s Matchbox Superfast cars. Test product — buy it on Depop.",
    details: [
      "5 x Matchbox Superfast cars",
      "1970s",
      "Test product — buy on Depop",
    ],
    category: "Diecast",
    era: "1970s",
    decade: "1970s",
    brand: "Matchbox",
    condition: "Used, good",
    price: 30,
    status: "available",
    platform: "Depop",
    platformUrl: "https://www.depop.com/search/?q=matchbox+superfast+1970s+lot",
    listedDate: "",
    pickup: "Postage available",
    photos: [],
    isBundle: true,
    active: true,
    test: true,
  },
  {
    slug: "looney-tunes-tazos-sealed-pack",
    title: "Sealed vintage Looney Tunes Tazos pack",
    tagline: "A sealed pack of Looney Tunes Tazos.",
    description:
      "A sealed vintage Looney Tunes Tazos pack. Test product — buy it on Depop.",
    details: [
      "Sealed vintage Looney Tunes Tazos pack",
      "Test product — buy on Depop",
    ],
    category: "Tazos/Pogs",
    era: "1990s",
    decade: "1990s",
    brand: "Looney Tunes",
    condition: "Sealed",
    price: 18,
    status: "available",
    platform: "Depop",
    platformUrl:
      "https://www.depop.com/search/?q=vintage+looney+tunes+tazos+sealed",
    listedDate: "",
    pickup: "Postage available",
    photos: [],
    isBundle: false,
    active: true,
    test: true,
  },
  {
    slug: "casio-f-91w-watch-working",
    title: "Vintage Casio F-91W watch, working",
    tagline: "The classic digital — working and ready to wear.",
    description:
      "A vintage Casio F-91W watch, working. Test product — buy it on Depop.",
    details: [
      "Vintage Casio F-91W",
      "Working",
      "Test product — buy on Depop",
    ],
    category: "Other Vintage",
    era: "1980s",
    decade: "1980s",
    brand: "Casio",
    condition: "Working",
    price: 35,
    status: "available",
    platform: "Depop",
    platformUrl: "https://www.depop.com/search/?q=vintage+casio+f-91w+watch",
    listedDate: "",
    pickup: "Postage available",
    photos: [],
    isBundle: false,
    active: true,
    test: true,
  },
  {
    slug: "goosebumps-bundle-10-books-1990s",
    title: "1990s Goosebumps bundle of 10 books",
    tagline: "Ten Goosebumps books — read them if you dare.",
    description:
      "A bundle of ten 1990s Goosebumps books. Test product — buy it on Depop.",
    details: [
      "10 x 1990s Goosebumps books",
      "Test product — buy on Depop",
    ],
    category: "80s/90s Books",
    era: "1990s",
    decade: "1990s",
    brand: "Scholastic",
    condition: "Used, good",
    price: 22,
    status: "available",
    platform: "Depop",
    platformUrl: "https://www.depop.com/search/?q=1990s+goosebumps+books+bundle",
    listedDate: "",
    pickup: "Postage available",
    photos: [],
    isBundle: true,
    active: true,
    test: true,
  },
];

/** The public catalogue — active listings only. Inactive records stay
 *  in the file (with their photos) so they can come back, but the shop
 *  never sees them. Swap the body for the eBay merge (see header) once
 *  the developer account is approved — callers never change. */
export function getPublicListings(): PublicListing[] {
  return PUBLIC_LISTINGS.filter((l) => l.active !== false);
}

export function getPublicListing(slug: string): PublicListing | undefined {
  return getPublicListings().find((l) => l.slug === slug);
}

export function availableListings(): PublicListing[] {
  return getPublicListings().filter((l) => l.status === "available");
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
  "1960s",
  "1970s",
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
