/** Pricing Workbench — pure maths (PROTOTYPE, Workstream 3).
 *
 * No network, no Supabase, no new dependencies. Comps are entered by hand
 * from a sold-listings search (eBay "Sold items", AU only, last 30–90 days,
 * same condition) — the app must never scrape eBay automatically.
 *
 * Fee warning: platform fees changed in 2026 and published guides disagree
 * (some still quote eBay's old 13.1% final-value fee; others report free
 * selling for AU private sellers under $25k/yr since 12 May 2026, with the
 * buyer paying a Buyer Protection fee instead). So fee rules are data the
 * user picks and can edit — never a hardcoded constant — and every preset
 * carries a "verify" note. Verify in eBay Seller Hub / Depop Help Centre
 * before pricing anything big.
 */

export interface SoldComp {
  id: string;
  /** What sold, in enough detail to recognise it again. */
  label: string;
  /** Final sold price in AUD (what the buyer paid for the item, excl. postage). */
  price: number;
  /** Where the sale was seen, e.g. "eBay AU sold", "Marketplace", "Gumtree". */
  source: string;
  /** Condition of the sold copy, e.g. "Mint carded", "Loose, good". */
  condition: string;
  /** Date sold, YYYY-MM-DD ("" if unknown). */
  dateSold: string;
}

export function newCompId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `comp-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export interface CompStats {
  count: number;
  median: number | null;
  mean: number | null;
  low: number | null;
  high: number | null;
  /** Comp ids that sit suspiciously far from the median — check before trusting. */
  outlierIds: string[];
}

export function median(values: number[]): number | null {
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Median / mean / range of sold comps. A comp is flagged as an outlier when
 *  it is more than 50% away from the median — usually a different variant,
 *  a chase, or a misread listing, and worth a second look. */
export function compStats(comps: SoldComp[]): CompStats {
  const prices = comps.map((c) => c.price).filter((p) => Number.isFinite(p) && p > 0);
  const med = median(prices);
  const low = prices.length ? Math.min(...prices) : null;
  const high = prices.length ? Math.max(...prices) : null;
  const mean = prices.length
    ? prices.reduce((a, b) => a + b, 0) / prices.length
    : null;
  const outlierIds =
    med === null
      ? []
      : comps
          .filter((c) => c.price > 0 && Math.abs(c.price - med) / med > 0.5)
          .map((c) => c.id);
  return { count: prices.length, median: med, mean, low, high, outlierIds };
}

/** Round a suggested price to a tidy whole dollar (collectables sell fine
 *  on whole dollars; .99 endings add nothing on Marketplace/eBay AU). */
export function tidyPrice(n: number): number {
  return Math.max(1, Math.round(n));
}

/** Suggested list price from the sold median.
 *  - "market": list at the median.
 *  - "move": 10% below the median — the usual fast-sale band.
 *  - "top": 10% above the median — only if the copy is genuinely better
 *    than the comps (mint, complete, rare variant). */
export type PriceStrategy = "market" | "move" | "top";

export function suggestedList(medianPrice: number | null, strategy: PriceStrategy): number | null {
  if (medianPrice === null || medianPrice <= 0) return null;
  const factor = strategy === "move" ? 0.9 : strategy === "top" ? 1.1 : 1;
  return tidyPrice(medianPrice * factor);
}

/** A platform's fee rule. `percent`/`fixed` are what the SELLER pays.
 *  `base` is what the fee is charged on. `verifyNote` tells the user where
 *  to check it — fee facts go stale, so the UI must show the date/source. */
export interface FeeModel {
  id: string;
  platform: "eBay" | "Marketplace" | "Depop" | "Vinted";
  label: string;
  percent: number;
  fixed: number;
  base: "price" | "price+postage";
  verifyNote: string;
}

export const FEE_PRESETS: FeeModel[] = [
  {
    id: "ebay-free",
    platform: "eBay",
    label: "eBay AU — free selling (private seller, under $25k/yr)",
    percent: 0,
    fixed: 0,
    base: "price",
    verifyNote: "Reported May 2026: no seller fee under $25k/yr; buyer pays Buyer Protection fee. VERIFY in Seller Hub — some guides still quote the old 13.1%.",
  },
  {
    id: "ebay-legacy",
    platform: "eBay",
    label: "eBay AU — 13.1% final-value fee (older / store rate)",
    percent: 13.1,
    fixed: 0,
    base: "price+postage",
    verifyNote: "The pre-May-2026 rate still quoted by many guides. Use only if Seller Hub shows this rate for your account.",
  },
  {
    id: "marketplace",
    platform: "Marketplace",
    label: "Facebook Marketplace — local pickup, no fee",
    percent: 0,
    fixed: 0,
    base: "price",
    verifyNote: "No fee for local pickup sales. Shipping via Marketplace may add fees — check the listing flow.",
  },
  {
    id: "vinted",
    platform: "Vinted",
    label: "Vinted — no seller fees",
    percent: 0,
    fixed: 0,
    base: "price",
    verifyNote: "Vinted charges the buyer a Buyer Protection fee; the seller pays nothing. Verify in Vinted Help Centre — fee facts change.",
  },
  {
    id: "depop",
    platform: "Depop",
    label: "Depop AU — 0% selling fee, 2.6% + $0.30 processing",
    percent: 2.6,
    fixed: 0.3,
    base: "price+postage",
    verifyNote: "10% commission scrapped 22 Jul 2026. Processing is charged on price + postage. Boosted listings add 8% — not included here.",
  },
];

export function feeFor(model: FeeModel, price: number, postageCharged: number): number {
  const base = model.base === "price+postage" ? price + postageCharged : price;
  return (base * model.percent) / 100 + model.fixed;
}

export interface PlatformNet {
  model: FeeModel;
  listPrice: number;
  fee: number;
  /** What lands in Mitch's pocket after fees and the postage he pays. */
  net: number;
  /** Profit after the item's cost too. */
  profit: number;
  /** Profit as a % of cost (null when cost is 0/unknown). */
  marginPct: number | null;
}

/** Net proceeds + profit per platform for one list price. */
export function platformNets(
  listPrice: number,
  cost: number,
  postageCost: number,
  postageCharged: number,
  models: FeeModel[],
): PlatformNet[] {
  return models.map((model) => {
    const fee = feeFor(model, listPrice, postageCharged);
    const net = listPrice + postageCharged - fee - postageCost;
    const profit = net - cost;
    return {
      model,
      listPrice,
      fee,
      net,
      profit,
      marginPct: cost > 0 ? (profit / cost) * 100 : null,
    };
  });
}

/** "Lowest I'll accept" — the list price at which profit hits zero on the
 *  most expensive platform (so accepting less than this loses money there).
 *  Solved by scanning upward in $1 steps; fees here are small and linear,
 *  so a scan is exact enough and easy to follow. */
export function lowestAccept(
  cost: number,
  postageCost: number,
  postageCharged: number,
  models: FeeModel[],
): number | null {
  if (models.length === 0) return null;
  for (let price = 1; price <= 10000; price += 1) {
    const worst = Math.min(
      ...models.map((m) => {
        const fee = feeFor(m, price, postageCharged);
        return price + postageCharged - fee - postageCost - cost;
      }),
    );
    if (worst >= 0) return price;
  }
  return null;
}

export function aud(n: number): string {
  return new Intl.NumberFormat("en-AU", {
    style: "currency",
    currency: "AUD",
    maximumFractionDigits: 2,
  }).format(n || 0);
}
