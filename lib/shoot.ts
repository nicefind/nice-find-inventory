/** Shoot Flow — data model (Workstream: end-to-end shoot flow, Dec 2026).
 *
 * One shoot batch = one shoot day. One shoot item (SKU) = one physical
 * item, with many photos and many platform listings.
 *
 * AI suggestions are stored WITH provenance (source + confidence +
 * alternatives) separately from the human-edited fields. Human edits
 * always win: editing a field clears its AI badge and never gets
 * overwritten by a later AI run without a warning.
 *
 * Shoot batches/items live in localStorage for now (same pattern as the
 * app's demo-mode items) so the flow works with zero schema change.
 * `supabase/schema.sql` also carries shoot_batches / shoot_items tables
 * for a future move to Supabase — the shape below matches them.
 * When a shoot item is approved it is created as a real inventory Item
 * (status "To list") via saveItem, so dashboard goal tracking and the
 * existing Stock/Photos/Social tabs see it.
 */

import type { Category, Item, PlatformName } from "./types";
import { aud, emptyItem, emptyPlatforms } from "./types";
import { compStats, lowestAccept, platformNets, suggestedList, FEE_PRESETS, type SoldComp, type PriceStrategy } from "./pricing";
import { depopDescription, ebayDescription, marketplaceDescription, vintedDescription } from "./platformCopy";

export const SHOOT_BATCHES_KEY = "nice-find-shoot-batches-v1";
export const SHOOT_ITEMS_KEY = "nice-find-shoot-items-v1";

export const SHOOT_STAGES = [
  { id: "setup", label: "Setup", hint: "Name the batch, set defaults" },
  { id: "upload", label: "Upload", hint: "Bulk photos into the batch" },
  { id: "group", label: "Group", hint: "One group = one item" },
  { id: "identify", label: "Identify", hint: "Title, category, clean photos" },
  { id: "price", label: "Price", hint: "Sold comps, suggested price" },
  { id: "review", label: "Review", hint: "Listings + readiness gate" },
  { id: "publish", label: "Publish", hint: "Platform matrix + export" },
] as const;

export type ShootStageId = (typeof SHOOT_STAGES)[number]["id"];

export type ShootPlatform = PlatformName | "Vinted";
export const SHOOT_PLATFORMS: ShootPlatform[] = ["eBay", "Marketplace", "Depop", "Vinted"];

export type PlatformCellStatus =
  | "not-started"
  | "ready"
  | "draft-sent"
  | "published"
  | "exported"
  | "listed"
  | "failed";

export interface PlatformCell {
  status: PlatformCellStatus;
  url: string;
  error: string;
  updatedAt: string;
}

export function emptyPlatformCell(): PlatformCell {
  return { status: "not-started", url: "", error: "", updatedAt: "" };
}

export interface AiAlternative {
  label: string;
  /** One-line differentiator, e.g. "Redline wheels vs Blackwall". */
  note: string;
  confidence: number;
}

export interface AiSuggestion {
  title: string;
  category: Category | "";
  eraBrand: string;
  condition: string;
  /** 0–100, or null when no AI suggestion has been filled in yet. */
  confidence: number | null;
  alternatives: AiAlternative[];
  /** What the AI is unsure about, in plain words. */
  unsureAbout: string;
  /** "ai" = filled by Muse, "human" = corrected by Mitch. */
  source: "ai" | "human" | null;
  /** Which fields a human has edited (those never get AI-overwritten). */
  humanEdited: string[];
}

export interface ShootComp extends SoldComp {
  /** "exact" | "close" | "flagged" — flagged comps are set aside from the median. */
  match: "exact" | "close" | "flagged";
  excluded: boolean;
}

export interface ShootItem {
  id: string;
  batchId: string;
  /** Library photo ids, in display order. Position 1 is the hero. */
  photoIds: string[];
  /** The stage this item is currently in (its pipeline state). */
  stage: ShootStageId;
  ai: AiSuggestion;
  title: string;
  category: Category | "";
  eraBrand: string;
  condition: string;
  completeness: string;
  flaws: string;
  cost: number;
  weightGrams: number;
  /** Photos this item is still waiting on (e.g. flaw close-up). */
  needsPhotos: string;
  /** Per-photo cleanup: "original" | "cleaned". Cleaned = canvas light/white-balance pass. */
  photoState: Record<string, "original" | "cleaned">;
  /** Cleaned photo URLs (keyed by library photo id). Originals are kept. */
  cleanedUrls: Record<string, string>;
  /** Photo preset applied to this item's photos. */
  photoPreset: "white" | "near-white" | "original";
  price: number;
  lowestAccept: number;
  strategy: PriceStrategy;
  feeModelId: string;
  comps: ShootComp[];
  masterDescription: string;
  copy: Record<ShootPlatform, string>;
  /** Which platform copies a human has edited (never AI-overwritten). */
  copyEdited: Record<ShootPlatform, boolean>;
  platforms: Record<ShootPlatform, PlatformCell>;
  /** Real inventory Item id once created in Stock. */
  linkedItemId: string;
  approved: boolean;
  /** What Nice Agent is doing / waiting on for this item. */
  workStatus: ItemWorkStatus;
  /** Grouping confidence for this item's photo group. Auto-groups start
   *  at "medium"; confirming the group sets "high". */
  groupConfidence: GroupConfidence;
  /** Explicitly flagged as unsure — surfaced first, blocks approval. */
  groupUnsure: boolean;
  /** True when this item is a bundle lot (several items sold as one). */
  isBundle: boolean;
  /** Photo id of the anchor shot: the whole bundle together, first. */
  anchorPhotoId: string;
  /** Note about this item's grouping, e.g. "two similar cars — check base stamp". */
  groupNote: string;
  createdAt: string;
  updatedAt: string;
}

/** Handover + visible status — the core of the Shoot Flow (Dec 2026).
 *  Mitch is time-poor: his touch points are shoot → upload → hand over →
 *  approve/correct in the review queue → post. Everything else is Muse's.
 *  The batch carries one explicit status he can read at a glance, and an
 *  activity timeline so he never has to ask "where is this up to?". */
export type BatchStatus = "draft" | "queued" | "in-progress" | "ready" | "done";

export const BATCH_STATUS_LABEL: Record<BatchStatus, string> = {
  draft: "Draft — still yours to finish",
  queued: "Queued — with Nice Agent",
  "in-progress": "In progress — Nice Agent working",
  ready: "Ready for your review",
  done: "Done",
};

export const BATCH_STATUS_STEPS: BatchStatus[] = ["queued", "in-progress", "ready", "done"];

export interface ShootActivity {
  id: string;
  at: string;
  actor: "you" | "nice-agent" | "system";
  text: string;
}

/** Per-item work status — what Nice Agent is doing / waiting on, per item. */
export type ItemWorkStatus =
  | "not-started"
  | "queued"
  | "identifying"
  | "cleaning"
  | "pricing"
  | "writing"
  | "waiting-price"
  | "waiting-review"
  | "needs-call"
  | "ready-to-post"
  | "done";

export const ITEM_WORK_LABEL: Record<ItemWorkStatus, string> = {
  "not-started": "Not started",
  queued: "Queued — Nice Agent will pick this up",
  identifying: "Nice Agent is identifying",
  cleaning: "Nice Agent is cleaning photos",
  pricing: "Nice Agent is pricing",
  writing: "Nice Agent is writing listings",
  "waiting-price": "Waiting for your price approval",
  "waiting-review": "Waiting for your review",
  "needs-call": "Needs your call — grouping unclear",
  "ready-to-post": "Ready to post",
  done: "Done",
};

/** Grouping confidence — a grouping error must never cascade into a wrong
 *  listing. Low-confidence groups are surfaced first, marked as needing
 *  Mitch's check, and block approval until he makes the call. */
export type GroupConfidence = "high" | "medium" | "low";

/** Pickup is Marketplace-only and always the same — it is never a batch
 *  setup field. It is applied at the Publish stage, to the Marketplace
 *  listing only (see generateAllCopy / approveItem). */
export const MARKETPLACE_PICKUP = "Mile End or Adelaide City";

export interface ShootBatch {
  id: string;
  name: string;
  shootDate: string;
  defaultPostage: number;
  /** Library photo ids uploaded into this batch (before grouping). */
  photoIds: string[];
  /** The stage the batch as a whole is up to. */
  stage: ShootStageId;
  /** Handover status — see BATCH_STATUS_LABEL. */
  status: BatchStatus;
  handedOverAt: string;
  /** Has Mitch confirmed the grouping is right? (the handover gate). */
  groupsConfirmed: boolean;
  /** One-line shoot note, e.g. "photos 12–18 are one bundle". */
  batchNote: string;
  /** Activity timeline — newest last. */
  log: ShootActivity[];
  createdAt: string;
  updatedAt: string;
}

export function newActivity(actor: ShootActivity["actor"], text: string): ShootActivity {
  return {
    id: newShootId("log"),
    at: new Date().toISOString(),
    actor,
    text,
  };
}

/** Plain-language pre-handover checklist: what Mitch still needs to do.
 *  Shown before handover; the handover button is only enabled when all
 *  rows are done. */
export interface HandoverCheck {
  id: string;
  label: string;
  done: boolean;
}

export function handoverChecklist(batch: ShootBatch, items: ShootItem[]): HandoverCheck[] {
  const assigned = new Set(items.flatMap((i) => i.photoIds));
  const ungrouped = batch.photoIds.filter((id) => !assigned.has(id)).length;
  return [
    {
      id: "photos",
      label: batch.photoIds.length > 0
        ? `${batch.photoIds.length} photo${batch.photoIds.length === 1 ? "" : "s"} uploaded`
        : "Upload your photos",
      done: batch.photoIds.length > 0,
    },
    {
      id: "grouped",
      label: ungrouped > 0
        ? `${ungrouped} photo${ungrouped === 1 ? "" : "s"} still ungrouped`
        : "Every photo grouped into an item",
      done: ungrouped === 0 && items.length > 0,
    },
    {
      id: "confirmed",
      label: batch.groupsConfirmed
        ? "Grouping confirmed — looks right"
        : "Confirm the groups look right",
      done: batch.groupsConfirmed,
    },
  ];
}

export function canHandOver(batch: ShootBatch, items: ShootItem[]): boolean {
  return handoverChecklist(batch, items).every((c) => c.done);
}

export function newShootId(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return `${prefix}-${crypto.randomUUID()}`;
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function emptyAiSuggestion(): AiSuggestion {
  return {
    title: "",
    category: "",
    eraBrand: "",
    condition: "",
    confidence: null,
    alternatives: [],
    unsureAbout: "",
    source: null,
    humanEdited: [],
  };
}

export function emptyShootItem(batchId: string, photoIds: string[]): ShootItem {
  const now = new Date().toISOString();
  return {
    id: newShootId("shoot"),
    batchId,
    photoIds,
    stage: "identify",
    ai: emptyAiSuggestion(),
    title: "",
    category: "",
    eraBrand: "",
    condition: "",
    completeness: "",
    flaws: "",
    cost: 0,
    weightGrams: 0,
    needsPhotos: "",
    photoState: {},
    cleanedUrls: {},
    photoPreset: "white",
    price: 0,
    lowestAccept: 0,
    strategy: "market",
    feeModelId: "ebay-free",
    comps: [],
    masterDescription: "",
    copy: { eBay: "", Marketplace: "", Depop: "", Vinted: "" },
    copyEdited: { eBay: false, Marketplace: false, Depop: false, Vinted: false },
    platforms: {
      eBay: emptyPlatformCell(),
      Marketplace: emptyPlatformCell(),
      Depop: emptyPlatformCell(),
      Vinted: emptyPlatformCell(),
    },
    linkedItemId: "",
    approved: false,
    workStatus: "not-started",
    groupConfidence: "medium",
    groupUnsure: false,
    isBundle: false,
    anchorPhotoId: "",
    groupNote: "",
    createdAt: now,
    updatedAt: now,
  };
}

export function emptyShootBatch(): ShootBatch {
  const today = new Date().toISOString().slice(0, 10);
  return {
    id: newShootId("batch"),
    name: "",
    shootDate: today,
    defaultPostage: 0,
    photoIds: [],
    stage: "setup",
    status: "draft",
    handedOverAt: "",
    groupsConfirmed: false,
    batchNote: "",
    log: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

/* ---------------- persistence (localStorage, demo-mode pattern) ---------------- */

function readJson<T>(key: string, fallback: T): T {
  try {
    if (typeof window === "undefined") return fallback;
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full / private mode — the flow keeps working in memory.
  }
}

export function loadBatches(): ShootBatch[] {
  return readJson<ShootBatch[]>(SHOOT_BATCHES_KEY, []);
}

export function loadShootItems(): ShootItem[] {
  return readJson<ShootItem[]>(SHOOT_ITEMS_KEY, []);
}

export function saveBatches(batches: ShootBatch[]) {
  writeJson(SHOOT_BATCHES_KEY, batches);
}

export function saveShootItems(items: ShootItem[]) {
  writeJson(SHOOT_ITEMS_KEY, items);
}

/* ---------------- readiness gate ---------------- */

export interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
  hint: string;
}

/** True when the grouping for this item still needs Mitch's call. */
export function needsGroupingCall(item: ShootItem): boolean {
  return item.groupUnsure || item.groupConfidence === "low";
}

/** Items sorted for review: "needs your call" first, then low confidence,
 *  then the rest in shoot order. */
export function sortForReview(items: ShootItem[]): ShootItem[] {
  const score = (i: ShootItem) => (needsGroupingCall(i) ? 0 : i.groupConfidence === "medium" ? 1 : 2);
  return [...items].sort((a, b) => score(a) - score(b));
}

/** The Stage 5 gate: an item can only be approved when every row is green.
 *  Grouping is the FIRST row — a grouping error must not cascade. */
export function readiness(item: ShootItem): ChecklistItem[] {
  return [
    {
      id: "grouping",
      label: "Grouping confirmed",
      done: !needsGroupingCall(item),
      hint: "Check the photos are one item (or one bundle) — split, merge or mark the anchor shot",
    },
    { id: "photos", label: "At least 1 photo", done: item.photoIds.length >= 1, hint: "Hero photo first" },
    { id: "title", label: "Title", done: item.title.trim().length > 0, hint: "Brand + model + year" },
    { id: "category", label: "Category", done: item.category !== "", hint: "Pick one" },
    { id: "condition", label: "Condition", done: item.condition.trim().length > 0, hint: "Be honest — flaws in the description" },
    { id: "price", label: "Price over $0", done: item.price > 0, hint: "From sold comps, or your call" },
    { id: "description", label: "Description written", done: item.masterDescription.trim().length > 20, hint: "A sentence or two is enough" },
  ];
}

export function isReady(item: ShootItem): boolean {
  return readiness(item).every((r) => r.done);
}

export function stageIndex(stage: ShootStageId): number {
  return SHOOT_STAGES.findIndex((s) => s.id === stage);
}

/** Count of items in a batch at each stage (for the stepper + progress). */
export function batchProgress(batchId: string, items: ShootItem[]): { done: number; total: number; approved: number; published: number } {
  const list = items.filter((i) => i.batchId === batchId);
  return {
    done: list.filter((i) => i.approved).length,
    total: list.length,
    approved: list.filter((i) => i.approved).length,
    published: list.filter((i) =>
      Object.values(i.platforms).some((p) => p.status === "published" || p.status === "listed"),
    ).length,
  };
}

/* ---------------- pricing (reuses lib/pricing.ts maths) ---------------- */

export function activeComps(item: ShootItem): ShootComp[] {
  return item.comps.filter((c) => !c.excluded && c.match !== "flagged" && c.price > 0);
}

export function priceSummary(item: ShootItem, postageCharged = 0) {
  const comps = activeComps(item);
  const stats = compStats(comps);
  const suggested = suggestedList(stats.median, item.strategy);
  const floor = lowestAccept(item.cost, 0, postageCharged, FEE_PRESETS);
  return { stats, suggested, floor };
}

export function platformNetsFor(item: ShootItem) {
  return platformNets(item.price, item.cost, 0, 0, FEE_PRESETS);
}

/* ---------------- listings copy ---------------- */

/** Build a real Item from a shoot item so the existing copy generators can run. */
export function toTempItem(item: ShootItem, pickup: string): Item {
  const base = emptyItem();
  return {
    ...base,
    id: item.linkedItemId || item.id,
    title: item.title,
    description: item.masterDescription,
    category: (item.category || "Other Vintage") as Category,
    eraBrand: item.eraBrand,
    condition: item.condition,
    completeness: item.completeness,
    cost: item.cost,
    askingPrice: item.price,
    pickupLocation: pickup,
    status: "To list",
    platforms: emptyPlatforms(),
  };
}

/** Generate all four platform copies in one go. Human-edited copies are
 *  never overwritten — only empty / AI-written ones are regenerated. */
export function generateAllCopy(item: ShootItem, pickup: string): Record<ShootPlatform, string> {
  const temp = toTempItem(item, pickup);
  const next = { ...item.copy };
  if (!item.copyEdited.eBay) next.eBay = ebayDescription(temp);
  if (!item.copyEdited.Marketplace) next.Marketplace = marketplaceDescription(temp);
  if (!item.copyEdited.Depop) next.Depop = depopDescription(temp);
  if (!item.copyEdited.Vinted) next.Vinted = vintedDescription(temp);
  return next;
}

/* ---------------- AI drafts from Muse ---------------- */

/** The concrete handover loop: Muse works through the batch in chat and
 *  returns one JSON block per item. Mitch pastes it into "Import AI
 *  drafts" and the suggestions land with source "ai" + confidence.
 *  Fields a human has edited are NEVER overwritten by an import. */
export interface AiDraftImport {
  shootItemId: string;
  title?: string;
  category?: string;
  eraBrand?: string;
  condition?: string;
  confidence?: number;
  unsureAbout?: string;
  alternatives?: AiAlternative[];
  masterDescription?: string;
  price?: number;
  lowestAccept?: number;
  comps?: { label: string; price: number; source: string; condition: string; dateSold: string }[];
}

export function parseAiDrafts(text: string): { drafts: AiDraftImport[]; error: string } {
  try {
    const parsed = JSON.parse(text) as unknown;
    const list = Array.isArray(parsed) ? parsed : (parsed as { items?: unknown[] }).items;
    if (!Array.isArray(list)) return { drafts: [], error: "Expected a JSON array of item drafts." };
    const drafts = list.filter((d): d is AiDraftImport => typeof d === "object" && d !== null && typeof (d as AiDraftImport).shootItemId === "string");
    return { drafts, error: drafts.length === 0 ? "No drafts with a shootItemId found." : "" };
  } catch {
    return { drafts: [], error: "That did not parse as JSON — check the pasted block and try again." };
  }
}

/** Merge one AI draft into a shoot item. Returns the patched item. */
export function applyAiDraft(item: ShootItem, draft: AiDraftImport): ShootItem {
  const edited = new Set(item.ai.humanEdited);
  const ai = { ...item.ai, source: "ai" as const };
  const patch: Partial<ShootItem> = {};
  if (draft.title && !edited.has("title")) {
    patch.title = draft.title;
    ai.title = draft.title;
  }
  if (draft.category && !edited.has("category")) {
    patch.category = draft.category as Category;
    ai.category = draft.category as Category;
  }
  if (draft.eraBrand && !edited.has("eraBrand")) {
    patch.eraBrand = draft.eraBrand;
    ai.eraBrand = draft.eraBrand;
  }
  if (draft.condition && !edited.has("condition")) {
    patch.condition = draft.condition;
    ai.condition = draft.condition;
  }
  if (typeof draft.confidence === "number") ai.confidence = Math.max(0, Math.min(100, draft.confidence));
  if (draft.unsureAbout) ai.unsureAbout = draft.unsureAbout;
  if (draft.alternatives) ai.alternatives = draft.alternatives;
  if (draft.masterDescription && !edited.has("masterDescription")) patch.masterDescription = draft.masterDescription;
  if (typeof draft.price === "number" && draft.price > 0 && !edited.has("price")) patch.price = draft.price;
  if (typeof draft.lowestAccept === "number" && draft.lowestAccept > 0 && !edited.has("lowestAccept")) patch.lowestAccept = draft.lowestAccept;
  if (draft.comps) {
    patch.comps = draft.comps.map((c) => ({
      id: newShootId("comp"),
      label: c.label,
      price: c.price,
      source: c.source,
      condition: c.condition,
      dateSold: c.dateSold,
      match: "close" as const,
      excluded: false,
    }));
  }
  return {
    ...item,
    ...patch,
    ai,
    stage: "review",
    workStatus: "waiting-review",
    updatedAt: new Date().toISOString(),
  };
}

/* ---------------- export pack (Depop / Vinted) ---------------- */

/** The copy-paste pack for platforms with no listing API. One file per item:
 *  title, price, per-platform copy, and photo URLs in order. */
export function exportPackText(item: ShootItem, photoUrls: string[]): string {
  const lines: string[] = [
    `Nice Find — ${item.title}`,
    ``,
    `Price: ${aud(item.price)}${item.lowestAccept > 0 ? ` · Lowest accept: ${aud(item.lowestAccept)}` : ""}`,
    item.eraBrand ? `Era / brand: ${item.eraBrand}` : "",
    item.condition ? `Condition: ${item.condition}` : "",
    item.completeness ? `Includes: ${item.completeness}` : "",
    ``,
    `--- eBay ---`,
    item.copy.eBay || "(not written yet)",
    ``,
    `--- Facebook Marketplace ---`,
    item.copy.Marketplace || "(not written yet)",
    ``,
    `--- Depop ---`,
    item.copy.Depop || "(not written yet)",
    ``,
    `--- Vinted ---`,
    item.copy.Vinted || "(not written yet)",
    ``,
    `--- Photos (in order, hero first) ---`,
    ...photoUrls.map((u, i) => `${i + 1}. ${u}`),
  ];
  return lines.filter((l) => l !== "").join("\n");
}

export function downloadText(filename: string, text: string) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      return true;
    } catch {
      return false;
    } finally {
      ta.remove();
    }
  }
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "item";
}
