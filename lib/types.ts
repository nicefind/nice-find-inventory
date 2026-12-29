/** General categories (Mitch, 12 Dec 2026; narrowed to eight 14 Dec — Home & Kitchen dropped): what the thing IS. Era lives
 *  in its own field, so no era or single-product names here. */
export type Category =
  | "Toys & Figures"
  | "Diecast & Models"
  | "Trading Cards & Discs"
  | "Books & Comics"
  | "Games & Puzzles"
  | "Film, TV & Music"
  | "Fashion & Accessories"
  | "Other Vintage";

export const CATEGORIES: Category[] = [
  "Toys & Figures",
  "Diecast & Models",
  "Trading Cards & Discs",
  "Books & Comics",
  "Games & Puzzles",
  "Film, TV & Music",
  "Fashion & Accessories",
  "Other Vintage",
];

/** Pre-12-Dec-2026 category names, mapped to the general set. Existing
 *  Supabase rows keep their old value until next save; reading through
 *  this helper means they display (and filter) correctly meanwhile. */
const LEGACY_CATEGORIES: Record<string, Category> = {
  Diecast: "Diecast & Models",
  "80s/90s Toys": "Toys & Figures",
  "80s/90s Books": "Books & Comics",
  "Pokémon Cards": "Trading Cards & Discs",
  "Tazos/Pogs": "Trading Cards & Discs",
  "Watches & Jewellery": "Fashion & Accessories",
  "Home & Kitchen": "Other Vintage",
  "Other Vintage": "Other Vintage",
};

export function normaliseCategory(value: unknown): Category {
  if (typeof value !== "string") return "Other Vintage";
  if ((CATEGORIES as string[]).includes(value)) return value as Category;
  return LEGACY_CATEGORIES[value] ?? "Other Vintage";
}

/** Item state is derived from platform states (29 Dec 2026 redesign) —
 *  never set by hand in the UI. Stored on the row so the shop feed and
 *  other readers keep working. Legacy "Watching" rows derive through. */
export type ItemStatus = "To photograph" | "To list" | "Listed" | "Sold";

export const ITEM_STATUSES: ItemStatus[] = [
  "To photograph",
  "To list",
  "Listed",
  "Sold",
];

export type PlatformName = "eBay" | "Marketplace" | "Depop";

export const PLATFORM_NAMES: PlatformName[] = [
  "eBay",
  "Marketplace",
  "Depop",
];

export type PlatformStatus = "Draft" | "Listed" | "Sold" | "Expired";

export const PLATFORM_STATUSES: PlatformStatus[] = [
  "Draft",
  "Listed",
  "Sold",
  "Expired",
];

export interface PlatformInfo {
  status: PlatformStatus;
  listedDate: string;
  url: string;
  /** Sold on another platform — this listing still needs taking down. */
  needsTakedown?: boolean;
  /** Date part of this bundle sold; the listing may promise more than remains. */
  staleSince?: string;
}

export type Platforms = Record<PlatformName, PlatformInfo>;

export function emptyPlatforms(): Platforms {
  return {
    eBay: { status: "Draft", listedDate: "", url: "" },
    Marketplace: { status: "Draft", listedDate: "", url: "" },
    Depop: { status: "Draft", listedDate: "", url: "" },
  };
}

export interface Item {
  id: string;
  title: string;
  description: string;
  category: Category;
  eraBrand: string;
  condition: string;
  completeness: string;
  cost: number;
  askingPrice: number;
  soldPrice: number;
  postage: number;
  fees: number;
  source: string;
  dateBought: string;
  pickupLocation: string;
  status: ItemStatus;
  createdAt: string;
  soldDate: string;
  priceNotes: string;
  platforms: Platforms;
  photos: string[];
  isSample: boolean;
  /** eBay draft offer ID ("" until a draft is sent). */
  ebayOfferId: string;
  /** "" = no draft, "draft" = draft on eBay (not live), "published" = live on eBay. */
  ebayDraftStatus: "" | "draft" | "published";
  /** Set when this sold record came out of a bundle item (partial sale).
   *  Persisted inside the platforms jsonb under "_meta" — no schema change. */
  parentId?: string;
  /** Reviewed platform copy from Shoot (human-edited versions win over
   *  generated copy in the sell panel). Persisted in platforms "_meta". */
  copy?: Partial<Record<PlatformName, string>>;
  /** Cost genuinely unknown (partial-bundle sale): profit reads "—",
   *  never a fake margin. Persisted in platforms "_meta" too. */
  costUnknown?: boolean;
}

/** The one truth for where an item sits. Platform states decide;
 *  legacy stored status only breaks ties for pre-redesign rows. */
export function deriveItemStatus(item: Item): ItemStatus {
  const states = PLATFORM_NAMES.map((p) => item.platforms[p]?.status);
  if (states.includes("Sold") || item.status === "Sold") return "Sold";
  if (states.includes("Listed")) return "Listed";
  if (
    (item.photos.length > 0 && item.askingPrice > 0) ||
    item.status === "To list" ||
    item.status === "Listed"
  )
    return "To list";
  return "To photograph";
}

/** Copy with status replaced by the derived value — every save path
 *  runs through this so stored status can never disagree. */
/** The one sold definition (29 Dec UX review #4): derived Sold, everywhere. */
export function isSold(item: Item): boolean {
  return deriveItemStatus(item) === "Sold";
}

/** One condition vocabulary app-wide (Shoot Review + Stock). */
export const CONDITIONS = ["New", "Like new", "Very good", "Good", "Acceptable", "For parts"] as const;

/** Map legacy free-text conditions ("Used (good)") onto the vocabulary;
 *  unknown values pass through untouched so nothing is silently lost. */
export function normaliseCondition(value: string): string {
  const v = value.trim();
  if (!v || (CONDITIONS as readonly string[]).includes(v)) return v;
  const lower = v.toLowerCase();
  if (lower.includes("like new")) return "Like new";
  if (lower.includes("very good")) return "Very good";
  if (lower.includes("for parts") || lower.includes("parts only")) return "For parts";
  if (lower.includes("acceptable") || lower.includes("fair")) return "Acceptable";
  if (lower === "new" || lower.includes("brand new") || lower.includes("sealed")) return "New";
  if (lower.includes("good") || lower.startsWith("used")) return "Good";
  return v;
}

/** Today's date in local YYYY-MM-DD (Adelaide mornings must not stamp yesterday). */
export function todayLocal(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export function withDerivedStatus(item: Item): Item {
  const status = deriveItemStatus(item);
  return status === item.status ? item : { ...item, status };
}

export function newItemId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `item-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function emptyItem(): Item {
  return {
    id: newItemId(),
    title: "",
    description: "",
    category: "Other Vintage",
    eraBrand: "",
    condition: "",
    completeness: "",
    cost: 0,
    askingPrice: 0,
    soldPrice: 0,
    postage: 0,
    fees: 0,
    source: "",
    dateBought: "",
    pickupLocation: "",
    status: "To photograph",
    createdAt: new Date().toISOString(),
    soldDate: "",
    priceNotes: "",
    platforms: emptyPlatforms(),
    photos: [],
    isSample: false,
    ebayOfferId: "",
    ebayDraftStatus: "",
  };
}

/** Money actually made on a sold item: sold price minus what it cost to buy, post and sell. */
export function realisedProfit(item: Item): number {
  return (item.soldPrice || 0) - (item.cost || 0) - (item.postage || 0) - (item.fees || 0);
}

/** Profit, or null when cost is unknown (partial-bundle sale) — sums skip
 *  nulls, screens show "—" instead of pretending the lot was all margin. */
export function itemProfit(item: Item): number | null {
  return item.costUnknown ? null : realisedProfit(item);
}

/** Money you would make if it sold at the asking price. */
export function potentialProfit(item: Item): number {
  return (item.askingPrice || 0) - (item.cost || 0) - (item.postage || 0) - (item.fees || 0);
}

/** A photo in the general library — uploaded in bulk, not yet attached to an item. */
export interface LibraryPhoto {
  id: string;
  url: string;
  /** Storage path inside the item-photos bucket (empty for demo-mode data URLs). */
  path: string;
  createdAt: string;
}

export function newLibraryId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `lib-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function aud(n: number): string {
  return new Intl.NumberFormat("en-AU", {
    style: "currency",
    currency: "AUD",
    maximumFractionDigits: 2,
  }).format(n || 0);
}

/** Earliest date any platform was listed, or null if never listed. */
export function earliestListedDate(item: Item): string | null {
  const dates = PLATFORM_NAMES.map((p) => item.platforms[p]?.listedDate).filter(
    (d): d is string => Boolean(d),
  );
  if (dates.length === 0) return null;
  return dates.sort()[0];
}

/** True if the item has been listed for 30+ days and is still listed. */
export function isStale(item: Item, now = new Date()): boolean {
  if (deriveItemStatus(item) !== "Listed") return false;
  const first = earliestListedDate(item);
  if (!first) return false;
  const listed = new Date(first);
  const days = (now.getTime() - listed.getTime()) / (1000 * 60 * 60 * 24);
  return days >= 30;
}

export function daysListed(item: Item, now = new Date()): number | null {
  const first = earliestListedDate(item);
  if (!first) return null;
  return Math.floor((now.getTime() - new Date(first).getTime()) / (1000 * 60 * 60 * 24));
}
