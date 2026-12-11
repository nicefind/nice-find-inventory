import { createHmac, randomBytes, timingSafeEqual } from "crypto";

// eBay Sell API client — server only. Uses secrets from env vars; never
// import this from client code.
//
// Sandbox-first by design: EBAY_ENVIRONMENT defaults to "sandbox".
// Production is only used when EBAY_ENVIRONMENT=production, and v1 of this
// app is sandbox-only — Mitch must explicitly say so before production
// is enabled.
//
// Nothing in this file ever publishes a listing on its own: creating an
// offer leaves it UNPUBLISHED, and only an explicit call to publishOffer
// (from the "Publish on eBay" button in the app) makes it live.
//
// Tokens are never logged. Access tokens live in memory only and are
// renewed shortly before they expire; the refresh token comes from the
// EBAY_REFRESH_TOKEN env var, which Mitch saves after connecting eBay
// in the app (the connect flow shows it to him once).

export type EbayEnvironment = "sandbox" | "production";

const SCOPES = [
  "https://api.ebay.com/oauth/api_scope/sell.inventory",
  "https://api.ebay.com/oauth/api_scope/sell.account",
];

export function ebayEnvironment(): EbayEnvironment {
  return (process.env.EBAY_ENVIRONMENT || "sandbox").toLowerCase() === "production"
    ? "production"
    : "sandbox";
}

export function ebayMarketplace(): string {
  return process.env.EBAY_MARKETPLACE_ID || "EBAY_AU";
}

function apiHost(env: EbayEnvironment): string {
  return env === "production" ? "https://api.ebay.com" : "https://api.sandbox.ebay.com";
}

function authHost(env: EbayEnvironment): string {
  return env === "production" ? "https://auth.ebay.com" : "https://auth.sandbox.ebay.com";
}

/** True when the app has the eBay app keys it needs to start the sign-in flow. */
export function isEbayConfigured(): boolean {
  return Boolean(
    process.env.EBAY_CLIENT_ID && process.env.EBAY_CLIENT_SECRET && process.env.EBAY_RU_NAME,
  );
}

/** The eBay sign-in page Mitch is sent to. The RuName (not a URL) is the
 *  redirect — eBay sends Mitch back to the app's callback with a code. */
export function buildAuthUrl(state: string): string {
  const env = ebayEnvironment();
  // Build the query string by hand with encodeURIComponent — do NOT use
  // URLSearchParams here. It encodes spaces as "+", and eBay's authorize
  // endpoint mishandles "+"-separated scopes: consent appears to succeed
  // but the redirect back to the Auth Accepted URL arrives with no code
  // and no state at all (diagnosed 11 Dec 2026 — every "+" URL failed,
  // every "%20" URL delivered code+state). encodeURIComponent gives %20.
  const params: Record<string, string> = {
    client_id: process.env.EBAY_CLIENT_ID || "",
    response_type: "code",
    redirect_uri: process.env.EBAY_RU_NAME || "",
    scope: SCOPES.join(" "),
    state,
  };
  const query = Object.entries(params)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join("&");
  return `${authHost(env)}/oauth2/authorize?${query}`;
}

/**
 * Stateless OAuth `state`: a signed, time-limited token that needs no
 * cookie. The old flow stored the state in a cookie and compared it on
 * callback — that broke whenever the sign-in opened in a different
 * browser or app than the one that started it (in-app browsers, PWAs,
 * Chrome Custom Tabs), because the cookie never arrived with the
 * callback. This token carries its own proof instead: HMAC-SHA256 over
 * the payload, keyed by EBAY_CLIENT_SECRET (server-only, never exposed).
 * The callback verifies the signature and the one-hour expiry, which
 * gives the same CSRF protection without depending on browser storage.
 * Single-use isn't needed here: the `code` eBay returns is itself
 * single-use, so a replayed state without a fresh code buys nothing.
 * The window is generous on purpose: the state is only a CSRF check,
 * and a slow sign-in (interruptions, captchas) shouldn't fail the flow.
 * The token is kept short (~33 chars: expiry + random + truncated MAC)
 * because eBay echoes the state back through its redirect — a long
 * token risks being cut short on the way, which would fail the check.
 */
export function signState(): string {
  const exp = Math.floor(Date.now() / 1000) + 3600; // one hour
  const body = `${exp.toString(36)}.${randomBytes(6).toString("base64url")}`;
  const sig = createHmac("sha256", process.env.EBAY_CLIENT_SECRET || "")
    .update(body)
    .digest("base64url")
    .slice(0, 16);
  return `${body}.${sig}`;
}

/** "ok" when the state is ours and unexpired; otherwise why it failed,
 *  so the callback page can say what actually went wrong. */
export function verifyState(state: string): "ok" | "expired" | "invalid" {
  try {
    const parts = state.split(".");
    if (parts.length !== 3) return "invalid";
    const [exp36, , sig] = parts;
    const body = `${parts[0]}.${parts[1]}`;
    const expected = createHmac("sha256", process.env.EBAY_CLIENT_SECRET || "")
      .update(body)
      .digest("base64url")
      .slice(0, 16);
    const sigBuf = Buffer.from(sig, "utf8");
    const expBuf = Buffer.from(expected, "utf8");
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) return "invalid";
    const exp = parseInt(exp36, 36);
    if (!Number.isFinite(exp)) return "invalid";
    return exp > Math.floor(Date.now() / 1000) ? "ok" : "expired";
  } catch {
    return "invalid";
  }
}

function basicAuth(): string {
  const id = process.env.EBAY_CLIENT_ID || "";
  const secret = process.env.EBAY_CLIENT_SECRET || "";
  return "Basic " + Buffer.from(`${id}:${secret}`).toString("base64");
}

/** Pull one readable message out of an eBay error response, if it has one. */
function ebayErrorMessage(data: unknown, fallback: string): string {
  if (data && typeof data === "object") {
    const errors = (data as { errors?: { message?: string; longMessage?: string }[] }).errors;
    if (Array.isArray(errors) && errors.length > 0) {
      return errors[0].longMessage || errors[0].message || fallback;
    }
    const message = (data as { message?: string }).message;
    if (typeof message === "string" && message) return message;
  }
  return fallback;
}

/** Exchange the authorisation code from the callback for tokens.
 *  Only the refresh token is returned — the caller shows it to Mitch once
 *  so he can save it as EBAY_REFRESH_TOKEN. Never log the result. */
export async function exchangeCodeForTokens(code: string): Promise<{
  refreshToken: string;
  environment: EbayEnvironment;
}> {
  const env = ebayEnvironment();
  const res = await fetch(`${apiHost(env)}/identity/v1/oauth2/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: basicAuth(),
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: process.env.EBAY_RU_NAME || "",
    }),
  });
  const data = (await res.json().catch(() => null)) as {
    refresh_token?: string;
    error_description?: string;
  } | null;
  if (!res.ok || !data?.refresh_token) {
    throw new Error(
      ebayErrorMessage(data, "eBay would not swap the sign-in code for a token. Try connecting again."),
    );
  }
  return { refreshToken: data.refresh_token, environment: env };
}

// In-memory access token only — never written to disk, never logged.
let cachedAccess: { token: string; expiresAt: number } | null = null;

async function getAccessToken(): Promise<string> {
  if (cachedAccess && Date.now() < cachedAccess.expiresAt - 60_000) {
    return cachedAccess.token;
  }
  const refreshToken = process.env.EBAY_REFRESH_TOKEN;
  if (!refreshToken) {
    throw new Error(
      "No eBay refresh token yet. Connect eBay in the app first, then save the token it shows you as EBAY_REFRESH_TOKEN in Vercel env vars.",
    );
  }
  const env = ebayEnvironment();
  const res = await fetch(`${apiHost(env)}/identity/v1/oauth2/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: basicAuth(),
    },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken }),
  });
  const data = (await res.json().catch(() => null)) as {
    access_token?: string;
    expires_in?: number;
  } | null;
  if (!res.ok || !data?.access_token) {
    cachedAccess = null;
    throw new Error(
      ebayErrorMessage(data, "eBay would not renew the sign-in. Reconnect eBay in the app."),
    );
  }
  cachedAccess = {
    token: data.access_token,
    expiresAt: Date.now() + (data.expires_in ?? 7200) * 1000,
  };
  return cachedAccess.token;
}

/** One authenticated call to eBay. Retries once after a 401 (stale token). */
export async function ebayFetch<T = unknown>(
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const env = ebayEnvironment();
  const doFetch = async (token: string) => {
    return fetch(`${apiHost(env)}${path}`, {
      method: options.method || "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "Accept-Language": "en-AU",
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  };

  let res = await doFetch(await getAccessToken());
  if (res.status === 401) {
    cachedAccess = null;
    res = await doFetch(await getAccessToken());
  }
  const data = (await res.json().catch(() => null)) as T | null;
  if (!res.ok) {
    throw new Error(ebayErrorMessage(data, `eBay said no (HTTP ${res.status}).`));
  }
  return (data ?? {}) as T;
}

// ---------------------------------------------------------------------------
// Inventory locations
// ---------------------------------------------------------------------------

export interface EbayLocation {
  locationId: string;
  name: string;
}

/** The locations on Mitch's eBay account (also a cheap way to check the
 *  sign-in still works — it needs a valid token and the sell.inventory scope). */
export async function listInventoryLocations(): Promise<EbayLocation[]> {
  const data = await ebayFetch<{ locations?: { locationId: string; name: string }[] }>(
    "/sell/inventory/v1/location?limit=100",
  );
  return (data.locations || []).map((l) => ({ locationId: l.locationId, name: l.name }));
}

/**
 * Make sure there is an inventory location to list from. If Mitch set
 * EBAY_LOCATION_KEY, use that. Otherwise create (once) a location called
 * "Adelaide" and use it — eBay ignores the create if it already exists.
 * The address is a placeholder for the item location; Mitch can change it
 * in Seller Hub later.
 */
export async function ensureLocationKey(): Promise<string> {
  const configured = process.env.EBAY_LOCATION_KEY;
  if (configured) return configured;
  const key = "adelaide";
  try {
    await ebayFetch("/sell/inventory/v1/location", {
      method: "POST",
      body: {
        locationId: key,
        name: "Adelaide",
        merchantLocationStatus: "ENABLED",
        locationTypes: ["WAREHOUSE"],
        location: {
          address: {
            addressLine1: "Adelaide",
            city: "Adelaide",
            stateOrProvince: "SA",
            postalCode: "5000",
            country: "AU",
          },
        },
      },
    });
  } catch (err) {
    // "Already exists" is fine — the location is there, use it. Anything
    // else is a real problem, but only surface it if the location is
    // genuinely missing (the offer call below would fail then anyway).
    const existing = await listInventoryLocations().catch(() => []);
    if (!existing.some((l) => l.locationId === key)) throw err;
  }
  return key;
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

// eBay category-tree ids per marketplace (EBAY_AU is 15).
const CATEGORY_TREES: Record<string, number> = {
  EBAY_US: 0,
  EBAY_GB: 3,
  EBAY_AU: 15,
  EBAY_DE: 77,
  EBAY_FR: 71,
  EBAY_IT: 101,
};

/** Ask eBay for the best category for a title. Falls back to the
 *  EBAY_CATEGORY_ID env var when set, or throws a plain-English error. */
export async function suggestCategoryId(title: string): Promise<string> {
  const configured = process.env.EBAY_CATEGORY_ID;
  if (configured) return configured;
  const treeId = CATEGORY_TREES[ebayMarketplace()] ?? 15;
  const data = await ebayFetch<{
    categorySuggestions?: { category: { categoryId: string; categoryName: string } }[];
  }>(
    `/commerce/taxonomy/v1/category_tree/${treeId}/get_category_suggestions?q=${encodeURIComponent(title)}`,
  );
  const first = data.categorySuggestions?.[0]?.category;
  if (!first?.categoryId) {
    throw new Error(
      "eBay could not suggest a category for this item. Set EBAY_CATEGORY_ID in Vercel env vars to the eBay category number and try again.",
    );
  }
  return first.categoryId;
}

// ---------------------------------------------------------------------------
// Listing drafts (create item + offer; the offer stays UNPUBLISHED)
// ---------------------------------------------------------------------------

export type EbayCondition =
  | "NEW"
  | "USED_EXCELLENT"
  | "USED_VERY_GOOD"
  | "USED_GOOD"
  | "USED_ACCEPTABLE"
  | "FOR_PARTS_OR_NOT_WORKING";

/** Map the app's free-text condition to an eBay condition. */
export function mapCondition(condition: string): EbayCondition {
  const c = (condition || "").toLowerCase();
  if (c.includes("not working") || c.includes("parts") || c.includes("broken")) {
    return "FOR_PARTS_OR_NOT_WORKING";
  }
  if (c.includes("used")) {
    if (c.includes("like new") || c.includes("excellent") || c.includes("mint")) return "USED_EXCELLENT";
    if (c.includes("very good")) return "USED_VERY_GOOD";
    if (c.includes("fair") || c.includes("acceptable")) return "USED_ACCEPTABLE";
    return "USED_GOOD";
  }
  if (c.includes("new")) return "NEW";
  return "USED_GOOD";
}

export interface DraftInput {
  sku: string;
  title: string;
  /** Master description, plain text. */
  description: string;
  /** Full eBay description (title + specs + postage note). */
  listingDescription: string;
  condition: string;
  /** Public http(s) photo URLs only — eBay cannot fetch data URLs. */
  photoUrls: string[];
  /** Asking price in AUD. */
  price: number;
}

/** Create the inventory item and the offer. The offer is a DRAFT — it is
 *  not visible to buyers until publishOffer is called. Returns the offer ID. */
export async function createDraftOffer(input: DraftInput): Promise<{ offerId: string }> {
  const marketplaceId = ebayMarketplace();
  const condition = mapCondition(input.condition);
  const title = input.title.slice(0, 80);
  const photoUrls = input.photoUrls.filter((u) => u.startsWith("http")).slice(0, 24);

  // Fail fast on the things that can stop a draft, before creating
  // anything on eBay.
  const fulfillmentPolicyId = process.env.EBAY_FULFILLMENT_POLICY_ID;
  const paymentPolicyId = process.env.EBAY_PAYMENT_POLICY_ID;
  const returnPolicyId = process.env.EBAY_RETURN_POLICY_ID;
  if (!fulfillmentPolicyId || !paymentPolicyId || !returnPolicyId) {
    throw new Error(
      "eBay needs business policies before it will take a listing. Create a Shipping, a Payment and a Return policy in eBay Seller Hub, then save their IDs as EBAY_FULFILLMENT_POLICY_ID, EBAY_PAYMENT_POLICY_ID and EBAY_RETURN_POLICY_ID in Vercel env vars (see README, “eBay listing”).",
    );
  }
  const categoryId = await suggestCategoryId(input.title);
  const locationKey = await ensureLocationKey();

  await ebayFetch(`/sell/inventory/v1/inventory_item/${encodeURIComponent(input.sku)}`, {
    method: "PUT",
    body: {
      availability: { shipToLocationAvailability: { quantity: 1 } },
      condition,
      ...(condition.startsWith("USED") && input.condition
        ? { conditionDescription: input.condition.slice(0, 1000) }
        : {}),
      product: {
        title,
        description: input.description || title,
        ...(photoUrls.length > 0 ? { imageUrls: photoUrls } : {}),
      },
    },
  });

  const offer = await ebayFetch<{ offerId: string }>("/sell/inventory/v1/offer", {
    method: "POST",
    body: {
      sku: input.sku,
      marketplaceId,
      format: "FIXED_PRICE",
      availableQuantity: 1,
      categoryId,
      listingDescription: input.listingDescription,
      listingPolicies: {
        fulfillmentPolicyId,
        paymentPolicyId,
        returnPolicyId,
      },
      pricingSummary: {
        price: { value: input.price.toFixed(2), currency: "AUD" },
      },
      listingDuration: "GTC",
      merchantLocationKey: locationKey,
    },
  });
  if (!offer.offerId) throw new Error("eBay did not return an offer ID for the draft.");
  return { offerId: offer.offerId };
}

// ---------------------------------------------------------------------------
// Fees + publish
// ---------------------------------------------------------------------------

export interface EbayFeeLine {
  type: string;
  value: number;
}

export interface EbayFees {
  total: number;
  currency: string;
  lines: EbayFeeLine[];
}

/** What eBay would charge for this offer (insertion + final value fees).
 *  Read-only — it does not list anything. */
export async function getListingFees(offerId: string): Promise<EbayFees> {
  const data = await ebayFetch<{
    feeSummaries?: { feeType: string; feeAmount: { value: string; currency: string } }[];
  }>(`/sell/inventory/v1/offer/${encodeURIComponent(offerId)}/get_listing_fees`, {
    method: "POST",
    body: { marketplaceId: ebayMarketplace() },
  });
  const lines: EbayFeeLine[] = (data.feeSummaries || []).map((f) => ({
    type: f.feeType,
    value: Number(f.feeAmount?.value || 0),
  }));
  const currency = data.feeSummaries?.[0]?.feeAmount?.currency || "AUD";
  return {
    total: lines.reduce((s, l) => s + l.value, 0),
    currency,
    lines,
  };
}

/** Publish a draft offer. This is the ONLY step that makes a listing live
 *  on eBay — it is only called from the explicit "Publish on eBay" button. */
export async function publishOffer(offerId: string): Promise<{ listingId: string }> {
  const data = await ebayFetch<{ listingId: string }>(
    `/sell/inventory/v1/offer/${encodeURIComponent(offerId)}/publish`,
    { method: "POST" },
  );
  if (!data.listingId) throw new Error("eBay did not return a listing ID after publishing.");
  return { listingId: data.listingId };
}

/** Public URL for a live listing. Sandbox listings live on the sandbox site. */
export function listingUrl(listingId: string): string {
  const host =
    ebayEnvironment() === "production" ? "www.ebay.com.au" : "www.sandbox.ebay.com";
  return `https://${host}/itm/${listingId}`;
}
