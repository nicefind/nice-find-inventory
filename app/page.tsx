"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CATEGORIES,
  ITEM_STATUSES,
  PLATFORM_NAMES,
  PLATFORM_STATUSES,
  aud,
  daysListed,
  earliestListedDate,
  emptyItem,
  emptyPlatforms,
  emptySocialPost,
  isStale,
  newItemId,
  newLibraryId,
  newSocialPostId,
  POST_STATUSES,
  potentialProfit,
  realisedProfit,
  type Category,
  type Item,
  type ItemStatus,
  type LibraryPhoto,
  type PlatformInfo,
  type PlatformName,
  type PlatformStatus,
  type PostStatus,
  type SocialPost,
} from "../lib/types";
import { deletePhotoFromSupabase, getSupabase, isSupabaseConfigured, uploadPhotoToSupabase } from "../lib/supabase";
import { resizeImageFile } from "../lib/images";
import { platformDescription, platformHint, instagramHashtags } from "../lib/platformCopy";
import { draftInstagramCaption } from "../lib/socialCopy";

const LOCAL_KEY = "nice-find-items-v1";
const LOCAL_LIBRARY_KEY = "nice-find-library-v1";
const LOCAL_SOCIAL_KEY = "nice-find-social-v1";
const GOAL = 50000;
const WEEKLY_PACE = 962;

function sampleItems(): Item[] {
  const now = new Date().toISOString();
  return [
    {
      ...emptyItem(),
      id: newItemId(),
      title: "Vintage ICE-BUSTERS Sno-Cone Maker (1985 Lanard Toys)",
      description:
        "Vintage ICE-BUSTERS sno-cone machine maker, 1985 Lanard Toys. Rare 80s Ghostbusters-craze knockoff.",
      category: "80s/90s Toys",
      eraBrand: "1985 Lanard Toys",
      condition: "Used (like new)",
      completeness: "Check for box, bowls, red shovel and instructions — the shovel matters for getting ice out.",
      cost: 20,
      askingPrice: 50,
      soldPrice: 0,
      postage: 0,
      fees: 0,
      source: "Facebook Marketplace",
      dateBought: "",
      pickupLocation: "Modbury Heights, Adelaide",
      status: "Watching",
      createdAt: now,
      soldDate: "",
      priceNotes: "Resale estimate $45–$60 (plausible range, not a confirmed sold price).",
      platforms: emptyPlatforms(),
      photos: [],
      isSample: true,
    },
    {
      ...emptyItem(),
      id: newItemId(),
      title: "Yo Yo Lot — 5 Vintage Coca-Cola Yo Yos",
      description: "5 x vintage Coca-Cola toy yo-yos.",
      category: "80s/90s Toys",
      eraBrand: "Coca-Cola — check for Russell / Championship branding",
      condition: "Used (good)",
      completeness: "Check photos for Russell / Championship branding and condition.",
      cost: 25,
      askingPrice: 60,
      soldPrice: 0,
      postage: 0,
      fees: 0,
      source: "Facebook Marketplace",
      dateBought: "",
      pickupLocation: "Adelaide, SA — no suburb listed, ask seller",
      status: "Watching",
      createdAt: now,
      soldDate: "",
      priceNotes:
        "If Russell Championship in good condition, $20–$30 each is plausible (Scammell Auctions previewed 4 for $80–$120 in Mar 2025). If common later promos, much lower.",
      platforms: emptyPlatforms(),
      photos: [],
      isSample: true,
    },
  ];
}

// Supabase rows use snake_case; the app uses camelCase.
function fromSocialRow(row: Record<string, unknown>): SocialPost {
  return {
    id: String(row.id ?? newSocialPostId()),
    itemId: String(row.item_id ?? ""),
    itemTitle: String(row.item_title ?? ""),
    photoUrl: String(row.photo_url ?? ""),
    caption: String(row.caption ?? ""),
    hashtags: String(row.hashtags ?? ""),
    status: (row.status as PostStatus) || "Idea",
    scheduledDate: row.scheduled_date ? String(row.scheduled_date).slice(0, 10) : "",
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

function toSocialRow(post: SocialPost): Record<string, unknown> {
  return {
    id: post.id,
    item_id: post.itemId,
    item_title: post.itemTitle,
    photo_url: post.photoUrl,
    caption: post.caption,
    hashtags: post.hashtags,
    status: post.status,
    scheduled_date: post.scheduledDate || null,
    created_at: post.createdAt,
  };
}

function fromRow(row: Record<string, unknown>): Item {
  const platforms = (row.platforms as Record<string, PlatformInfo> | null) || {};
  const merged = emptyPlatforms();
  for (const name of PLATFORM_NAMES) {
    if (platforms[name]) merged[name] = { ...merged[name], ...platforms[name] };
  }
  return {
    id: String(row.id ?? newItemId()),
    title: String(row.title ?? ""),
    description: String(row.description ?? ""),
    category: (row.category as Category) || "Other Vintage",
    eraBrand: String(row.era_brand ?? ""),
    condition: String(row.condition ?? ""),
    completeness: String(row.completeness ?? ""),
    cost: Number(row.cost ?? 0),
    askingPrice: Number(row.asking_price ?? 0),
    soldPrice: Number(row.sold_price ?? 0),
    postage: Number(row.postage ?? 0),
    fees: Number(row.fees ?? 0),
    source: String(row.source ?? ""),
    dateBought: row.date_bought ? String(row.date_bought).slice(0, 10) : "",
    pickupLocation: String(row.pickup_location ?? ""),
    status: (row.status as ItemStatus) || "To photograph",
    createdAt: String(row.created_at ?? new Date().toISOString()),
    soldDate: row.sold_date ? String(row.sold_date).slice(0, 10) : "",
    priceNotes: String(row.price_notes ?? ""),
    platforms: merged,
    photos: Array.isArray(row.photos) ? (row.photos as string[]) : [],
    isSample: Boolean(row.is_sample ?? false),
    ebayOfferId: String(row.ebay_offer_id ?? ""),
    ebayDraftStatus: (row.ebay_draft_status as "" | "draft" | "published") || "",
  };
}

function toRow(item: Item): Record<string, unknown> {
  // The eBay columns only go out once they have a value. On an old schema
  // (before supabase/schema.sql is re-run) those columns do not exist yet,
  // and including them would make every save fail — so a plain item save
  // keeps working until Mitch runs the schema update.
  const row: Record<string, unknown> = {
    id: item.id,
    title: item.title,
    description: item.description,
    category: item.category,
    era_brand: item.eraBrand,
    condition: item.condition,
    completeness: item.completeness,
    cost: item.cost,
    asking_price: item.askingPrice,
    sold_price: item.soldPrice,
    postage: item.postage,
    fees: item.fees,
    source: item.source,
    date_bought: item.dateBought || null,
    pickup_location: item.pickupLocation,
    status: item.status,
    created_at: item.createdAt,
    sold_date: item.soldDate || null,
    price_notes: item.priceNotes,
    platforms: item.platforms,
    photos: item.photos,
    is_sample: item.isSample,
  };
  if (item.ebayOfferId || item.ebayDraftStatus) {
    row.ebay_offer_id = item.ebayOfferId;
    row.ebay_draft_status = item.ebayDraftStatus;
  }
  return row;
}

// Today's date in local YYYY-MM-DD, for defaulting a sold date.
function todayLocal(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

// One display label per stage, used everywhere (chips, Overview, dropdown, cards).
const STATUS_LABELS: Record<ItemStatus, string> = {
  "To photograph": "Needs photo",
  "To list": "Ready to list",
  Listed: "Listed",
  Sold: "Sold",
  Watching: "Watching",
};

function csvCell(v: string | number): string {
  const s = String(v ?? "");
  return `"${s.replace(/"/g, '""')}"`;
}

// One plain-English stage per item, instead of three platform pills.
function stageLabel(item: Item): string {
  if (item.status === "Sold") return "Sold";
  if (item.status === "To photograph") return "Needs photo";
  if (item.status === "To list") return "Ready to list";
  if (item.status === "Listed") {
    const n = PLATFORM_NAMES.filter((p) => item.platforms[p].status === "Listed").length;
    return n > 0 ? `Listed on ${n} place${n === 1 ? "" : "s"}` : "Listed";
  }
  return "Watching";
}

function listedCount(item: Item): number {
  return PLATFORM_NAMES.filter((p) => item.platforms[p].status === "Listed").length;
}

type Chip = "all" | "needs-photo" | "to-list" | "listed" | "sold" | "stale";

// eBay connection as reported by /api/ebay/status (booleans only, no secrets).
interface EbayStatus {
  configured: boolean;
  environment: string;
  connected: boolean;
  error?: string;
}

interface EbayFees {
  total: number;
  currency: string;
  lines: { type: string; value: number }[];
}

const CHIPS: { id: Chip; label: string }[] = [
  { id: "all", label: "All" },
  { id: "needs-photo", label: "Needs photo" },
  { id: "to-list", label: "Ready to list" },
  { id: "listed", label: "Listed" },
  { id: "sold", label: "Sold" },
  { id: "stale", label: "Stale (30+ days)" },
];

export default function Home() {
  const [items, setItems] = useState<Item[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [chip, setChip] = useState<Chip>("all");
  const [catFilter, setCatFilter] = useState("All");
  const [sort, setSort] = useState("newest");
  const [tab, setTab] = useState<"stock" | "photos" | "social" | "overview">("stock");
  const [library, setLibrary] = useState<LibraryPhoto[]>([]);
  const [libraryMissing, setLibraryMissing] = useState(false);
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [socialMissing, setSocialMissing] = useState(false);
  const [postDraft, setPostDraft] = useState<SocialPost | null>(null);
  const [uploadingLibrary, setUploadingLibrary] = useState(false);
  const [showLibraryPicker, setShowLibraryPicker] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activePlatform, setActivePlatform] = useState<PlatformName>("eBay");
  const [showForm, setShowForm] = useState(false);
  const [draft, setDraft] = useState<Item>(emptyItem());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showMore, setShowMore] = useState(false);
  const [showSell, setShowSell] = useState(false);
  const [copiedKey, setCopiedKey] = useState("");
  const [uploading, setUploading] = useState(false);
  // eBay listing (sandbox in v1): connection status, draft fees, action state.
  const [ebayStatus, setEbayStatus] = useState<EbayStatus | null>(null);
  const [ebayFees, setEbayFees] = useState<EbayFees | null>(null);
  const [ebayBusy, setEbayBusy] = useState(false);
  const [ebayMsg, setEbayMsg] = useState("");

  // Load items once.
  useEffect(() => {
    async function load() {
      const supabase = getSupabase();
      if (supabase) {
        const { data, error: err } = await supabase
          .from("items")
          .select("*")
          .order("created_at", { ascending: false });
        if (err) {
          setError(`Could not load from Supabase: ${err.message}. Check your env vars and that supabase/schema.sql has been run.`);
        } else {
          setItems((data || []).map((r) => fromRow(r as Record<string, unknown>)));
        }
        // Photo library lives in its own table (added in P1). If it is not
        // there yet, the schema has not been re-run — say so in the Photos tab.
        const { data: lib, error: libErr } = await supabase
          .from("library_photos")
          .select("*")
          .order("created_at", { ascending: false });
        if (libErr) {
          setLibraryMissing(true);
        } else {
          setLibrary((lib || []).map((r) => ({
            id: String((r as Record<string, unknown>).id ?? newLibraryId()),
            url: String((r as Record<string, unknown>).url ?? ""),
            path: String((r as Record<string, unknown>).path ?? ""),
            createdAt: String((r as Record<string, unknown>).created_at ?? new Date().toISOString()),
          })));
        }
        // Social posts live in their own table (added with the Social tab).
        // If it is not there yet, the schema has not been re-run — say so
        // in the Social tab.
        const { data: social, error: socialErr } = await supabase
          .from("social_posts")
          .select("*")
          .order("created_at", { ascending: false });
        if (socialErr) {
          setSocialMissing(true);
        } else {
          setPosts((social || []).map((r) => fromSocialRow(r as Record<string, unknown>)));
        }
      } else {
        try {
          const raw = localStorage.getItem(LOCAL_KEY);
          if (raw) setItems(JSON.parse(raw) as Item[]);
          const rawLib = localStorage.getItem(LOCAL_LIBRARY_KEY);
          if (rawLib) setLibrary(JSON.parse(rawLib) as LibraryPhoto[]);
          const rawSocial = localStorage.getItem(LOCAL_SOCIAL_KEY);
          if (rawSocial) setPosts(JSON.parse(rawSocial) as SocialPost[]);
        } catch {
          setItems([]);
        }
      }
      setLoaded(true);
    }
    load();
  }, []);

  // Local demo mode: persist to localStorage whenever items change.
  useEffect(() => {
    if (!loaded || isSupabaseConfigured) return;
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(items));
    } catch {
      // localStorage full (large photos) — the app still works in memory.
    }
  }, [items, loaded]);

  // Local demo mode: persist the photo library too.
  useEffect(() => {
    if (!loaded || isSupabaseConfigured) return;
    try {
      localStorage.setItem(LOCAL_LIBRARY_KEY, JSON.stringify(library));
    } catch {
      // localStorage full — the library still works in memory.
    }
  }, [library, loaded]);

  // Local demo mode: persist social posts too.
  useEffect(() => {
    if (!loaded || isSupabaseConfigured) return;
    try {
      localStorage.setItem(LOCAL_SOCIAL_KEY, JSON.stringify(posts));
    } catch {
      // localStorage full — posts still work in memory.
    }
  }, [posts, loaded]);

  // eBay: check the connection once (keys set? does the saved sign-in work?).
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/ebay/status");
        setEbayStatus((await res.json()) as EbayStatus);
      } catch {
        setEbayStatus({ configured: false, environment: "sandbox", connected: false, error: "Could not reach the app." });
      }
    })();
  }, []);

  // eBay: when the open item has a draft, fetch what eBay would charge.
  const selectedEbayOfferId = selectedId
    ? items.find((i) => i.id === selectedId)?.ebayOfferId || ""
    : "";
  const selectedEbayDraftStatus = selectedId
    ? items.find((i) => i.id === selectedId)?.ebayDraftStatus || ""
    : "";
  useEffect(() => {
    if (selectedEbayDraftStatus !== "draft" || !selectedEbayOfferId) {
      setEbayFees(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/ebay/fees?offerId=${encodeURIComponent(selectedEbayOfferId)}`);
        const data = await res.json();
        if (!cancelled) setEbayFees(res.ok ? (data.fees as EbayFees) : null);
      } catch {
        if (!cancelled) setEbayFees(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedEbayOfferId, selectedEbayDraftStatus]);

  // URLs already attached to an item, so the library can mark them "Used".
  const usedPhotoUrls = useMemo(
    () => new Set(items.flatMap((i) => i.photos)),
    [items],
  );
  const unusedLibraryCount = library.filter((p) => !usedPhotoUrls.has(p.url)).length;
  const readyPostsCount = posts.filter((p) => p.status === "Ready").length;

  // Social posts, soonest scheduled first; unscheduled after, newest first.
  const sortedPosts = useMemo(() => {
    return [...posts].sort((a, b) => {
      if (a.scheduledDate && b.scheduledDate) return a.scheduledDate.localeCompare(b.scheduledDate);
      if (a.scheduledDate) return -1;
      if (b.scheduledDate) return 1;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [posts]);

  const dashboard = useMemo(() => {
    const unsold = items.filter((i) => i.status !== "Sold");
    const sold = items.filter((i) => i.status === "Sold" || i.soldPrice > 0);
    const totalStockCost = unsold.reduce((s, i) => s + (i.cost || 0), 0);
    const totalListedValue = items
      .filter((i) => i.status === "Listed")
      .reduce((s, i) => s + (i.askingPrice || 0), 0);
    const totalSold = sold.reduce((s, i) => s + (i.soldPrice || 0), 0);
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    const soldThisWeek = sold
      .filter((i) => i.soldDate && new Date(i.soldDate) >= weekAgo)
      .reduce((s, i) => s + (i.soldPrice || 0), 0);
    const profit = sold.reduce((s, i) => s + realisedProfit(i), 0);
    const staleCount = items.filter((i) => isStale(i)).length;
    const needsPhoto = items.filter((i) => i.status === "To photograph").length;
    const toList = items.filter((i) => i.status === "To list").length;
    return { totalStockCost, totalListedValue, totalSold, soldThisWeek, profit, staleCount, soldCount: sold.length, needsPhoto, toList };
  }, [items]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = items.filter((i) => {
      if (catFilter !== "All" && i.category !== catFilter) return false;
      if (chip === "needs-photo" && i.status !== "To photograph") return false;
      if (chip === "to-list" && i.status !== "To list") return false;
      if (chip === "listed" && i.status !== "Listed") return false;
      if (chip === "sold" && i.status !== "Sold") return false;
      if (chip === "stale" && !isStale(i)) return false;
      if (q) {
        const hay = `${i.title} ${i.description} ${i.eraBrand} ${i.source} ${i.category} ${i.pickupLocation}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    list = [...list];
    if (sort === "newest") list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (sort === "oldest-listed") {
      list.sort((a, b) => {
        const da = earliestListedDate(a);
        const db = earliestListedDate(b);
        if (!da && !db) return 0;
        if (!da) return 1;
        if (!db) return -1;
        return da.localeCompare(db);
      });
    }
    if (sort === "highest-profit") list.sort((a, b) => potentialProfit(b) - potentialProfit(a));
    return list;
  }, [items, search, catFilter, chip, sort]);

  async function saveItem(item: Item) {
    const supabase = getSupabase();
    if (supabase) {
      const { error: err } = await supabase.from("items").upsert(toRow(item));
      if (err) {
        setError(`Could not save to Supabase: ${err.message}`);
        return false;
      }
    }
    setItems((prev) => {
      const exists = prev.some((i) => i.id === item.id);
      return exists ? prev.map((i) => (i.id === item.id ? item : i)) : [item, ...prev];
    });
    return true;
  }

  async function handleSaveForm() {
    if (!draft.title.trim()) {
      setError("Give the item a title first.");
      return;
    }
    // A $0 asking price is almost always a forgotten field, not a free item.
    if (draft.askingPrice === 0 && draft.status !== "Sold" && !window.confirm("Asking price is $0 — save it like that?")) {
      return;
    }
    setError("");
    const today = new Date().toISOString().slice(0, 10);
    const toSave: Item = {
      ...draft,
      title: draft.title.trim(),
      // Marking an item Sold without a sold date used to make "Sold this week" read $0.
      soldDate: draft.status === "Sold" && !draft.soldDate ? today : draft.soldDate,
    };
    const ok = await saveItem(toSave);
    if (ok) {
      setShowForm(false);
      setEditingId(null);
      setDraft(emptyItem());
    }
  }

  async function handleDelete(id: string, title: string) {
    if (!window.confirm(`Delete “${title}”? This cannot be undone.`)) return;
    const supabase = getSupabase();
    if (supabase) {
      const { error: err } = await supabase.from("items").delete().eq("id", id);
      if (err) {
        setError(`Could not delete from Supabase: ${err.message}`);
        return;
      }
    }
    setItems((prev) => prev.filter((i) => i.id !== id));
    setSelectedId(null);
  }

  async function updatePlatform(item: Item, platform: PlatformName, patch: Partial<PlatformInfo>) {
    const next: Item = {
      ...item,
      platforms: { ...item.platforms, [platform]: { ...item.platforms[platform], ...patch } },
    };
    const supabase = getSupabase();
    if (supabase) {
      const { error: err } = await supabase
        .from("items")
        .update({ platforms: next.platforms })
        .eq("id", item.id);
      if (err) {
        setError(`Could not save platform status: ${err.message}`);
        return;
      }
    }
    setItems((prev) => prev.map((i) => (i.id === item.id ? next : i)));
  }

  async function markAsSold(item: Item) {
    const next: Item = { ...item, status: "Sold", soldPrice: item.soldPrice || item.askingPrice, soldDate: item.soldDate || todayLocal() };
    const ok = await saveItem(next);
    if (ok) setSelectedId(item.id);
  }

  /** Patch one item in local state (the eBay API routes already saved it
   *  to Supabase — this just keeps the screen in step). */
  function patchItem(id: string, patch: Partial<Item>) {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  }

  /** Send this item to eBay as a draft. Nothing goes live — the draft
   *  sits unpublished on eBay until Mitch taps "Publish on eBay". */
  async function sendEbayDraft(item: Item) {
    setEbayBusy(true);
    setEbayMsg("");
    try {
      const res = await fetch("/api/ebay/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId: item.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEbayMsg(data.error || "Could not send the draft to eBay.");
        return;
      }
      patchItem(item.id, { ebayOfferId: data.offerId, ebayDraftStatus: "draft" });
    } catch {
      setEbayMsg("Could not reach the app — check your connection and try again.");
    } finally {
      setEbayBusy(false);
    }
  }

  /** Publish the eBay draft — the one step that makes the listing live.
   *  Only ever runs from an explicit tap, after a confirm. */
  async function publishEbay(item: Item) {
    if (!window.confirm(`Publish this draft on eBay at ${aud(item.askingPrice)}? Buyers will see it straight away.`)) return;
    setEbayBusy(true);
    setEbayMsg("");
    try {
      const res = await fetch("/api/ebay/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId: item.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEbayMsg(data.error || "Could not publish the draft on eBay.");
        return;
      }
      patchItem(item.id, {
        ebayDraftStatus: "published",
        platforms: {
          ...item.platforms,
          eBay: { status: "Listed", listedDate: todayLocal(), url: data.listingUrl },
        },
      });
      if (data.warning) setEbayMsg(data.warning);
    } catch {
      setEbayMsg("Could not reach the app — check your connection and try again.");
    } finally {
      setEbayBusy(false);
    }
  }

  async function handlePhotoFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    const urls: string[] = [];
    for (const file of Array.from(files)) {
      const resized = await resizeImageFile(file);
      if (isSupabaseConfigured) {
        const uploaded = await uploadPhotoToSupabase(draft.id, resized);
        if (uploaded) urls.push(uploaded.url);
      } else {
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.readAsDataURL(resized);
        });
        urls.push(dataUrl);
      }
    }
    if (urls.length > 0) setDraft((d) => ({ ...d, photos: [...d.photos, ...urls] }));
    setUploading(false);
  }

  /** Move one of the draft's photos left/right, or to the front (the hero). */
  function moveDraftPhoto(index: number, dir: -1 | 1 | "first") {
    setDraft((d) => {
      const photos = [...d.photos];
      if (dir === "first") {
        const [p] = photos.splice(index, 1);
        photos.unshift(p);
      } else {
        const target = index + dir;
        if (target < 0 || target >= photos.length) return d;
        [photos[index], photos[target]] = [photos[target], photos[index]];
      }
      return { ...d, photos };
    });
  }

  /** Bulk-upload photos into the general library (not attached to any item yet). */
  async function handleLibraryFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    if (isSupabaseConfigured && libraryMissing) {
      setError("Photo library table not found — re-run supabase/schema.sql in Supabase (SQL Editor), then reload.");
      return;
    }
    setUploadingLibrary(true);
    const added: LibraryPhoto[] = [];
    for (const file of Array.from(files)) {
      const resized = await resizeImageFile(file);
      if (isSupabaseConfigured) {
        const uploaded = await uploadPhotoToSupabase("library", resized, "library");
        if (!uploaded) continue;
        const supabase = getSupabase();
        const id = newLibraryId();
        const { error: err } = await supabase!.from("library_photos").insert({
          id,
          url: uploaded.url,
          path: uploaded.path,
          created_at: new Date().toISOString(),
        });
        if (err) {
          setError(`Could not save library photo: ${err.message}`);
          continue;
        }
        added.push({ id, url: uploaded.url, path: uploaded.path, createdAt: new Date().toISOString() });
      } else {
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.readAsDataURL(resized);
        });
        added.push({ id: newLibraryId(), url: dataUrl, path: "", createdAt: new Date().toISOString() });
      }
    }
    if (added.length > 0) setLibrary((prev) => [...added, ...prev]);
    setUploadingLibrary(false);
  }

  /** Remove a photo from the library. If an item already uses it, only the
   * library entry is removed — the file stays so the item keeps its photo. */
  async function deleteLibraryPhoto(photo: LibraryPhoto) {
    const used = usedPhotoUrls.has(photo.url);
    if (!window.confirm(used
      ? "This photo is used on an item. Remove it from the library? The item keeps its copy."
      : "Remove this photo from the library?")) return;
    const supabase = getSupabase();
    if (supabase) {
      if (!used && photo.path) await deletePhotoFromSupabase(photo.path);
      const { error: err } = await supabase.from("library_photos").delete().eq("id", photo.id);
      if (err) {
        setError(`Could not delete library photo: ${err.message}`);
        return;
      }
    }
    setLibrary((prev) => prev.filter((p) => p.id !== photo.id));
  }

  /** Save a social post (insert or update). */
  async function savePost(post: SocialPost) {
    const supabase = getSupabase();
    if (supabase) {
      if (socialMissing) {
        setError("Social posts table not found — re-run supabase/schema.sql in Supabase (SQL Editor), then reload.");
        return false;
      }
      const { error: err } = await supabase.from("social_posts").upsert(toSocialRow(post));
      if (err) {
        setError(`Could not save post to Supabase: ${err.message}`);
        return false;
      }
    }
    setPosts((prev) => {
      const exists = prev.some((p) => p.id === post.id);
      return exists ? prev.map((p) => (p.id === post.id ? post : p)) : [post, ...prev];
    });
    return true;
  }

  async function deletePost(post: SocialPost) {
    if (!window.confirm(`Delete this post draft${post.itemTitle ? ` for “${post.itemTitle}”` : ""}? This cannot be undone.`)) return;
    const supabase = getSupabase();
    if (supabase) {
      const { error: err } = await supabase.from("social_posts").delete().eq("id", post.id);
      if (err) {
        setError(`Could not delete post from Supabase: ${err.message}`);
        return;
      }
    }
    setPosts((prev) => prev.filter((p) => p.id !== post.id));
    setPostDraft(null);
  }

  /** Start a post from an item: pre-fills its first photo, a caption draft
   *  and hashtags from the item's details. Nothing is published. */
  function createPostFromItem(item: Item) {
    const post: SocialPost = {
      ...emptySocialPost(),
      itemId: item.id,
      itemTitle: item.title,
      photoUrl: item.photos[0] || "",
      caption: draftInstagramCaption(item),
      hashtags: instagramHashtags(item),
      status: "Idea",
    };
    setPostDraft(post);
    setTab("social");
    setSelectedId(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function loadSamples() {
    const samples = sampleItems();
    for (const s of samples) {
      await saveItem(s);
    }
  }

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(""), 2000);
  }

  function exportCsv() {
    const headers = ["Title", "Category", "Era/Brand", "Condition", "Completeness", "Cost (AUD)", "Asking price (AUD)", "Sold price (AUD)", "Postage (AUD)", "Fees (AUD)", "Profit (AUD)", "Source", "Date bought", "Pickup location", "Status", "Sold date", "Price notes", "eBay status", "eBay URL", "Marketplace status", "Marketplace URL", "Depop status", "Depop URL", "Photos"];
    const rows = items.map((i) =>
      [
        i.title, i.category, i.eraBrand, i.condition, i.completeness,
        i.cost, i.askingPrice, i.soldPrice, i.postage, i.fees,
        i.status === "Sold" ? realisedProfit(i) : potentialProfit(i),
        i.source, i.dateBought, i.pickupLocation, i.status, i.soldDate, i.priceNotes,
        i.platforms.eBay.status, i.platforms.eBay.url,
        i.platforms.Marketplace.status, i.platforms.Marketplace.url,
        i.platforms.Depop.status, i.platforms.Depop.url,
        i.photos.join(" "),
      ].map(csvCell).join(","),
    );
    const csv = [headers.map(csvCell).join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "nice-find-inventory.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  function openAdd() {
    setDraft(emptyItem());
    setEditingId(null);
    setShowMore(false);
    setShowSell(false);
    setShowForm(true);
    setSelectedId(null);
  }

  function openEdit(item: Item) {
    setDraft(item);
    setEditingId(item.id);
    // Folded sections open automatically when they already have data.
    setShowMore(Boolean(item.eraBrand || item.condition || item.completeness || item.source || item.dateBought || item.pickupLocation || item.priceNotes || item.category !== "Other Vintage"));
    setShowSell(Boolean(item.soldPrice || item.soldDate || item.postage || item.fees || item.status === "Sold"));
    setShowForm(true);
    setSelectedId(null);
  }

  function jumpToChip(c: Chip) {
    setChip(c);
    setTab("stock");
    setSelectedId(null);
    setShowForm(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const progressPct = Math.min(100, (dashboard.totalSold / GOAL) * 100);
  const selected = selectedId ? items.find((i) => i.id === selectedId) || null : null;

  return (
    <main className="wrap">
      <header className="top">
        <div className="brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/nice-find-logo.jpg" alt="Nice Find logo" className="logo" />
          <div>
            <h1>nice find</h1>
            <p className="sub">Vintage collectables · Adelaide · eBay · Facebook Marketplace · Depop</p>
          </div>
        </div>
        <button className="btn primary" onClick={openAdd}>+ Add item</button>
      </header>

      <div className="goal-line">
        <strong>{aud(dashboard.totalSold)} sold</strong>
        <span>of $50,000 · {progressPct.toFixed(1)}% · {aud(GOAL - dashboard.totalSold)} to go</span>
        <span>· target pace {aud(WEEKLY_PACE)} / week</span>
      </div>
      <div className="progress"><div style={{ width: `${progressPct}%` }} /></div>

      <div className="tabs" role="tablist" aria-label="Sections">
        <button className={tab === "stock" && !selected ? "active" : ""} onClick={() => { setTab("stock"); setSelectedId(null); }}>Stock</button>
        <button className={tab === "photos" && !selected ? "active" : ""} onClick={() => { setTab("photos"); setSelectedId(null); }}>Photos{unusedLibraryCount > 0 ? ` (${unusedLibraryCount})` : ""}</button>
        <button className={tab === "social" && !selected ? "active" : ""} onClick={() => { setTab("social"); setSelectedId(null); setPostDraft(null); }}>Social{readyPostsCount > 0 ? ` (${readyPostsCount} ready)` : ""}</button>
        <button className={tab === "overview" ? "active" : ""} onClick={() => { setTab("overview"); setSelectedId(null); }}>Overview</button>
      </div>

      {isSupabaseConfigured ? (
        <div className="banner live">Connected to Supabase — items and photos sync across devices.</div>
      ) : (
        <div className="banner demo">
          <strong>Local demo mode — connect Supabase to sync.</strong> Items are saved in this browser only for now.
          Add your Supabase URL and anon key to <code>.env.local</code> (see README) and redeploy to sync everywhere.
        </div>
      )}
      {error && <div className="banner error">{error}</div>}
      {dashboard.staleCount > 0 && tab === "overview" && (
        <div className="banner error">{dashboard.staleCount} item{dashboard.staleCount === 1 ? " is" : "s are"} stale — listed 30+ days ago. Consider a price drop, new photos, or relisting.</div>
      )}

      {showForm && (
        <section className="form">
          <h2>{editingId ? "Edit item" : "Add item"}</h2>
          <label>Title *</label>
          <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="e.g. Vintage ICE-BUSTERS Sno-Cone Maker" />
          <label>Photos</label>
          <input type="file" accept="image/*" multiple onChange={(e) => handlePhotoFiles(e.target.files)} />
          {uploading && <p>Uploading photos…</p>}
          {library.length > 0 && (
            <div className="row" style={{ marginTop: 8 }}>
              <button className="btn small" onClick={() => setShowLibraryPicker((v) => !v)}>
                {showLibraryPicker ? "Hide library" : `Pick from library (${unusedLibraryCount} unused)`}
              </button>
            </div>
          )}
          {showLibraryPicker && (
            <div className="lib-grid" style={{ marginTop: 8 }}>
              {library.map((p) => {
                const inDraft = draft.photos.includes(p.url);
                const used = usedPhotoUrls.has(p.url);
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`lib-thumb${inDraft ? " picked" : ""}`}
                    onClick={() => {
                      if (inDraft) {
                        setDraft({ ...draft, photos: draft.photos.filter((u) => u !== p.url) });
                      } else {
                        setDraft({ ...draft, photos: [...draft.photos, p.url] });
                      }
                    }}
                    title={inDraft ? "Tap to remove from this item" : used ? "Already used on an item — tap to add anyway" : "Tap to add to this item"}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.url} alt="Library photo" />
                    {inDraft && <span className="lib-badge picked-badge">✓ Added</span>}
                    {!inDraft && used && <span className="lib-badge">Used</span>}
                  </button>
                );
              })}
            </div>
          )}
          {draft.photos.length > 0 && (
            <div className="photos" style={{ marginTop: 8 }}>
              {draft.photos.map((p, i) => (
                <span key={i} style={{ position: "relative" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p} alt={`Photo ${i + 1}`} />
                  {i === 0 && <span className="lib-badge picked-badge" style={{ top: 2, left: 2, right: "auto" }}>First</span>}
                  <button className="btn small danger" style={{ position: "absolute", top: 2, right: 2 }} onClick={() => setDraft({ ...draft, photos: draft.photos.filter((_, j) => j !== i) })}>✕</button>
                  <span style={{ position: "absolute", bottom: 2, left: 2, display: "flex", gap: 2 }}>
                    <button className="btn small" style={{ padding: "2px 6px" }} disabled={i === 0} onClick={() => moveDraftPhoto(i, -1)} title="Move earlier">‹</button>
                    <button className="btn small" style={{ padding: "2px 6px" }} disabled={i === draft.photos.length - 1} onClick={() => moveDraftPhoto(i, 1)} title="Move later">›</button>
                    {i !== 0 && <button className="btn small" style={{ padding: "2px 6px" }} onClick={() => moveDraftPhoto(i, "first")} title="Make first photo">★</button>}
                  </span>
                </span>
              ))}
            </div>
          )}
          <div className="cols">
            <div>
              <label>Paid (AUD)</label>
              <input type="number" min="0" step="0.01" value={draft.cost} onChange={(e) => setDraft({ ...draft, cost: Number(e.target.value) })} />
            </div>
            <div>
              <label>Asking price (AUD)</label>
              <input type="number" min="0" step="0.01" value={draft.askingPrice} onChange={(e) => setDraft({ ...draft, askingPrice: e.target.value === "" ? 0 : Number(e.target.value) })} />
            </div>
          </div>
          <label>Description</label>
          <textarea value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} placeholder="The description everything else is generated from." />

          <details open={showMore} onToggle={(e) => setShowMore((e.target as HTMLDetailsElement).open)}>
            <summary>More details</summary>
            <label>Category</label>
            <select value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value as Category })}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <label>Era / brand</label>
            <input value={draft.eraBrand} onChange={(e) => setDraft({ ...draft, eraBrand: e.target.value })} placeholder="e.g. 1985 Lanard Toys" />
            <label>Condition</label>
            <input value={draft.condition} onChange={(e) => setDraft({ ...draft, condition: e.target.value })} placeholder="e.g. Used (like new)" />
            <label>Completeness notes</label>
            <textarea value={draft.completeness} onChange={(e) => setDraft({ ...draft, completeness: e.target.value })} placeholder="Box, instructions, parts included / missing…" />
            <label>Source</label>
            <input value={draft.source} onChange={(e) => setDraft({ ...draft, source: e.target.value })} placeholder="e.g. Facebook Marketplace" />
            <label>Date bought</label>
            <input type="date" value={draft.dateBought} onChange={(e) => setDraft({ ...draft, dateBought: e.target.value })} />
            <label>Pickup location</label>
            <input value={draft.pickupLocation} onChange={(e) => setDraft({ ...draft, pickupLocation: e.target.value })} placeholder="e.g. Modbury Heights, Adelaide" />
            <label>Price / comp notes</label>
            <textarea value={draft.priceNotes} onChange={(e) => setDraft({ ...draft, priceNotes: e.target.value })} placeholder="Sold comps, resale estimates, what to check…" />
            {draft.status === "Sold" ? (
              <p className="meta">Sold — platform listings are hidden for sold items. Change the overall status back to Listed to edit them.</p>
            ) : (
              <>
              <h3>Platform listings</h3>
              {PLATFORM_NAMES.map((p) => (
              <div className="platform" key={p}>
                <h4>{p === "Marketplace" ? "Facebook Marketplace" : p}</h4>
                <div className="fields">
                  <div>
                    <label>Status</label>
                    <select value={draft.platforms[p].status} onChange={(e) => setDraft({ ...draft, platforms: { ...draft.platforms, [p]: { ...draft.platforms[p], status: e.target.value as PlatformStatus } } })}>
                      {PLATFORM_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <div>
                    <label>Listed date</label>
                    <input type="date" value={draft.platforms[p].listedDate} onChange={(e) => setDraft({ ...draft, platforms: { ...draft.platforms, [p]: { ...draft.platforms[p], listedDate: e.target.value } } })} />
                  </div>
                </div>
                <label>Listing URL</label>
                <input value={draft.platforms[p].url} onChange={(e) => setDraft({ ...draft, platforms: { ...draft.platforms, [p]: { ...draft.platforms[p], url: e.target.value } } })} placeholder="https://…" />
              </div>
            ))}
              </>
            )}
          </details>

          <details open={showSell} onToggle={(e) => setShowSell((e.target as HTMLDetailsElement).open)}>
            <summary>When it sells</summary>
            <label>Overall status</label>
            <select value={draft.status} onChange={(e) => {
              const nextStatus = e.target.value as ItemStatus;
              setDraft({ ...draft, status: nextStatus, soldDate: nextStatus === "Sold" && !draft.soldDate ? todayLocal() : draft.soldDate });
            }}>
              {ITEM_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
            </select>
            <div className="cols">
              <div>
                <label>Sold price (AUD)</label>
                <input type="number" min="0" step="0.01" value={draft.soldPrice} onChange={(e) => setDraft({ ...draft, soldPrice: Number(e.target.value) })} />
              </div>
              <div>
                <label>Sold date</label>
                <input type="date" value={draft.soldDate} onChange={(e) => setDraft({ ...draft, soldDate: e.target.value })} />
              </div>
              <div>
                <label>Postage (AUD)</label>
                <input type="number" min="0" step="0.01" value={draft.postage} onChange={(e) => setDraft({ ...draft, postage: Number(e.target.value) })} />
              </div>
              <div>
                <label>Fees (AUD)</label>
                <input type="number" min="0" step="0.01" value={draft.fees} onChange={(e) => setDraft({ ...draft, fees: Number(e.target.value) })} />
              </div>
            </div>
          </details>

          <div className="row" style={{ marginTop: 16 }}>
            <button className="btn primary" onClick={handleSaveForm}>{editingId ? "Save changes" : "Add item"}</button>
            <button className="btn" onClick={() => { setShowForm(false); setEditingId(null); }}>Cancel</button>
          </div>
        </section>
      )}

      {selected ? (
        <section>
          <button className="btn small" onClick={() => setSelectedId(null)}>← Back to stock</button>
          {selected.photos.length > 0 && (
            <div className="photos" style={{ marginTop: 12 }}>
              {selected.photos.map((p, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={i} src={p} alt={`${selected.title} photo ${i + 1}`} className={i === 0 ? "hero detail-hero" : ""} />
              ))}
            </div>
          )}
          <div style={{ marginTop: 12 }}>
            <span className={`pill${selected.status === "Sold" ? " sold" : ""}`}>{stageLabel(selected)}</span>
            <span className="pill">{selected.category}</span>
            {selected.isSample && <span className="pill sample">Sample</span>}
            {isStale(selected) && <span className="pill stale">Stale — listed {daysListed(selected)} days</span>}
          </div>
          <h2>{selected.title}</h2>
          <p className="price-line">Paid {aud(selected.cost)} · Asking {aud(selected.askingPrice)}{selected.status === "Sold" ? ` · Sold ${aud(selected.soldPrice)}` : ""}</p>
          {selected.description && <p className="desc">{selected.description}</p>}
          <p className="meta">
            {[selected.eraBrand, selected.condition, selected.source, selected.pickupLocation, selected.dateBought ? `Bought ${selected.dateBought}` : ""].filter(Boolean).join(" · ")}
          </p>
          {selected.completeness && <p className="meta">Completeness: {selected.completeness}</p>}
          {selected.priceNotes && <p className="meta">Notes: {selected.priceNotes}</p>}

          {selected.status === "Sold" ? (
            <div className="sold-summary">
              <h3 style={{ margin: "0 0 4px" }}>Sold</h3>
              <p style={{ margin: "0 0 4px" }}>
                <strong>Sold for {aud(selected.soldPrice)}</strong>
                {selected.soldDate ? ` · ${selected.soldDate}` : ""}
                {(() => {
                  const soldOn = PLATFORM_NAMES.filter((p) => selected.platforms[p].status === "Sold");
                  return soldOn.length > 0 ? ` · via ${soldOn.map((p) => (p === "Marketplace" ? "Facebook Marketplace" : p)).join(", ")}` : "";
                })()}
              </p>
              <p style={{ margin: 0 }}>
                Paid {aud(selected.cost)} · Profit {aud(realisedProfit(selected))}
                {selected.postage || selected.fees ? ` · Postage ${aud(selected.postage)} · Fees ${aud(selected.fees)}` : " · No postage or fees"}
              </p>
            </div>
          ) : (
            <>
            <h3>Sell it</h3>
            <div className="plat-tabs">
              {PLATFORM_NAMES.map((p) => (
                <button key={p} className={activePlatform === p ? "active" : ""} onClick={() => setActivePlatform(p)}>
                  {p === "Marketplace" ? "Facebook Marketplace" : p}
                  <span className="plat-badge">{selected.platforms[p].status}</span>
                </button>
              ))}
            </div>
            </>
          )}
          {selected.status !== "Sold" && (() => {
            const p = activePlatform;
            const info = selected.platforms[p];
            const text = platformDescription(p, selected);
            const key = `${selected.id}-${p}`;
            return (
              <div className="platform">
                <p className="hint">{platformHint(p)}</p>
                <div className="fields">
                  <div>
                    <label>Status</label>
                    <select value={info.status} onChange={(e) => updatePlatform(selected, p, { status: e.target.value as PlatformStatus })}>
                      {PLATFORM_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <div>
                    <label>Listed date</label>
                    <input type="date" value={info.listedDate} onChange={(e) => updatePlatform(selected, p, { listedDate: e.target.value })} />
                  </div>
                </div>
                <label>Listing URL</label>
                <input value={info.url} onChange={(e) => updatePlatform(selected, p, { url: e.target.value })} placeholder="https://…" />
                <pre>{text}</pre>
                <div className="row">
                  <button className="btn small" onClick={() => copyText(key, text)}>
                    {copiedKey === key ? "✓ Copied" : `Copy ${p} description`}
                  </button>
                  {info.url && <a href={info.url} target="_blank" rel="noreferrer">Open listing ↗</a>}
                </div>
                {p === "eBay" && (
                  <div style={{ marginTop: 12, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
                    <h4>eBay listing</h4>
                    {ebayStatus === null ? (
                      <p className="hint">Checking eBay…</p>
                    ) : !ebayStatus.configured ? (
                      <p className="hint">eBay isn’t connected yet. Add the eBay keys in Vercel env vars — see the README, “eBay listing”. Sandbox only for now.</p>
                    ) : !ebayStatus.connected ? (
                      <>
                        <p className="hint">eBay keys are set, but the connection didn’t work{ebayStatus.error ? `: ${ebayStatus.error}` : "."}</p>
                        <div className="row">
                          <a className="btn small" href="/api/ebay/auth">Connect eBay</a>
                        </div>
                      </>
                    ) : (
                      <>
                        <p className="hint">eBay connected ({ebayStatus.environment === "sandbox" ? "sandbox — test listings only" : "production"}).</p>
                        {selected.ebayDraftStatus === "draft" && selected.ebayOfferId ? (
                          <>
                            <p className="meta">Draft on eBay — offer {selected.ebayOfferId}. Not live yet, buyers can’t see it.</p>
                            {ebayFees ? (
                              <p className="meta">eBay fees: about {aud(ebayFees.total)}{ebayFees.lines.length > 0 ? ` (${ebayFees.lines.map((l) => `${l.type.replace(/_/g, " ").toLowerCase()}: ${aud(l.value)}`).join(", ")})` : ""}</p>
                            ) : (
                              <p className="hint">Checking fees…</p>
                            )}
                            <div className="row">
                              <button className="btn primary small" disabled={ebayBusy} onClick={() => publishEbay(selected)}>
                                {ebayBusy ? "Publishing…" : "Publish on eBay"}
                              </button>
                              <button className="btn small" disabled={ebayBusy} onClick={() => sendEbayDraft(selected)}>Send a fresh draft</button>
                            </div>
                          </>
                        ) : selected.ebayDraftStatus === "published" ? (
                          <p className="meta">Live on eBay — the listing link is in the URL box above.</p>
                        ) : (
                          <>
                            {!isSupabaseConfigured && <p className="hint">Set up Supabase first — drafts need it.</p>}
                            <div className="row">
                              <button
                                className="btn small"
                                disabled={ebayBusy || !isSupabaseConfigured || selected.askingPrice <= 0 || selected.photos.filter((u) => u.startsWith("http")).length === 0}
                                onClick={() => sendEbayDraft(selected)}
                              >
                                {ebayBusy ? "Sending draft…" : "Send to eBay (draft)"}
                              </button>
                            </div>
                            {selected.askingPrice <= 0 && <p className="hint">Set an asking price first — eBay needs a price.</p>}
                            {selected.photos.filter((u) => u.startsWith("http")).length === 0 && <p className="hint">Add a photo first — eBay needs a photo link.</p>}
                          </>
                        )}
                        {ebayMsg && <p className="hint" style={{ color: "var(--accent)" }}>{ebayMsg}</p>}
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          <div className="sticky-bar">
            <button className="btn" onClick={() => openEdit(selected)}>Edit</button>
            <button className="btn" onClick={() => createPostFromItem(selected)}>Create post</button>
            {selected.status !== "Sold" && (
              <button className="btn sold-btn" onClick={() => markAsSold(selected)}>Mark as sold</button>
            )}
            <button className="btn danger" onClick={() => handleDelete(selected.id, selected.title)}>Delete</button>
          </div>
          {posts.filter((p) => p.itemId === selected.id).length > 0 && (
            <div style={{ marginTop: 12 }}>
              <h3 style={{ marginBottom: 4 }}>Posts for this item</h3>
              {posts.filter((p) => p.itemId === selected.id).map((p) => (
                <button key={p.id} className="todo-row" onClick={() => { setPostDraft(p); setTab("social"); setSelectedId(null); }}>
                  <span>{p.status === "Posted" ? "✓ " : ""}{p.caption.split("\n")[0] || "Untitled post"}</span>
                  <span className="count">{p.status}{p.scheduledDate ? ` · ${p.scheduledDate}` : ""}</span>
                </button>
              ))}
            </div>
          )}
        </section>
      ) : tab === "overview" ? (
        <section>
          <section className="dash" aria-label="Dashboard">
            <div className="stat"><div className="k">Stock cost</div><div className="v">{aud(dashboard.totalStockCost)}</div><div className="s">cost of unsold stock</div></div>
            <div className="stat"><div className="k">Listed value</div><div className="v">{aud(dashboard.totalListedValue)}</div><div className="s">asking price of listed items</div></div>
            <div className="stat"><div className="k">Total sold</div><div className="v">{aud(dashboard.totalSold)}</div><div className="s">{dashboard.soldCount} item{dashboard.soldCount === 1 ? "" : "s"} sold</div></div>
            <div className="stat"><div className="k">Sold this week</div><div className="v">{aud(dashboard.soldThisWeek)}</div><div className="s">target pace: {aud(WEEKLY_PACE)} / week</div></div>
            <div className="stat"><div className="k">Profit so far</div><div className="v">{aud(dashboard.profit)}</div><div className="s">sold price − cost − postage − fees</div></div>
            <div className="stat">
              <div className="k">Goal: $50,000</div>
              <div className="v">{progressPct.toFixed(1)}%</div>
              <div className="progress"><div style={{ width: `${progressPct}%` }} /></div>
              <div className="s">{aud(GOAL - dashboard.totalSold)} to go</div>
            </div>
          </section>
          <h2>Next up</h2>
          <button className="todo-row" onClick={() => jumpToChip("needs-photo")}>
            <span>Needs photo</span><span className="count">{dashboard.needsPhoto}</span>
          </button>
          <button className="todo-row" onClick={() => jumpToChip("to-list")}>
            <span>Ready to list</span><span className="count">{dashboard.toList}</span>
          </button>
          <button className="todo-row" onClick={() => jumpToChip("stale")}>
            <span>Stale — listed 30+ days</span><span className="count">{dashboard.staleCount}</span>
          </button>
          <div className="row" style={{ marginTop: 16 }}>
            <button className="btn" onClick={exportCsv} disabled={items.length === 0}>Export CSV</button>
          </div>
        </section>
      ) : tab === "social" ? (
        <section>
          <h2>Social — Instagram posts</h2>
          <p className="meta">
            Plan and draft Instagram posts linked to your items. Pick a photo, edit the caption
            and hashtags, set a date — then copy the caption and post it from your phone.
            This app never posts to Instagram for you.
          </p>
          {socialMissing && (
            <div className="banner error">
              The social posts table is not in Supabase yet. Re-run <code>supabase/schema.sql</code> in the
              Supabase SQL Editor, then reload this page.
            </div>
          )}
          <div className="row" style={{ marginBottom: 12 }}>
            <button className="btn primary" onClick={() => setPostDraft(emptySocialPost())}>+ New post</button>
          </div>

          {postDraft && (() => {
            const linkedItem = postDraft.itemId ? items.find((i) => i.id === postDraft.itemId) || null : null;
            const photoChoices = [...new Set([...(linkedItem ? linkedItem.photos : []), ...library.map((p) => p.url)])];
            const fullCaption = [postDraft.caption.trim(), postDraft.hashtags.trim()].filter(Boolean).join("\n\n");
            const copyKey = `social-${postDraft.id}`;
            return (
              <section className="form">
                <h2>{posts.some((p) => p.id === postDraft.id) ? "Edit post" : "New post"}</h2>
                {postDraft.itemTitle && <p className="meta">Linked item: {postDraft.itemTitle}</p>}
                <label>Photo</label>
                {photoChoices.length > 0 ? (
                  <div className="lib-grid">
                    {photoChoices.map((u) => (
                      <button
                        key={u}
                        type="button"
                        className={`lib-thumb${postDraft.photoUrl === u ? " picked" : ""}`}
                        onClick={() => setPostDraft({ ...postDraft, photoUrl: u })}
                        title="Use this photo for the post"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={u} alt="Post photo option" />
                        {postDraft.photoUrl === u && <span className="lib-badge picked-badge">✓ Photo</span>}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="meta">No photos yet — add photos to the item, or upload some to the Photos tab first. You can still draft the caption.</p>
                )}
                {postDraft.photoUrl && (
                  <div className="row" style={{ marginTop: 8 }}>
                    <button className="btn small" onClick={() => setPostDraft({ ...postDraft, photoUrl: "" })}>Remove photo</button>
                  </div>
                )}
                <label style={{ marginTop: 12 }}>Caption</label>
                <textarea value={postDraft.caption} onChange={(e) => setPostDraft({ ...postDraft, caption: e.target.value })} placeholder="Write the caption…" rows={8} />
                <label>Hashtags</label>
                <input value={postDraft.hashtags} onChange={(e) => setPostDraft({ ...postDraft, hashtags: e.target.value })} placeholder="#vintage #retro …" />
                <div className="cols">
                  <div>
                    <label>Status</label>
                    <select value={postDraft.status} onChange={(e) => setPostDraft({ ...postDraft, status: e.target.value as PostStatus })}>
                      {POST_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <div>
                    <label>Scheduled date</label>
                    <input type="date" value={postDraft.scheduledDate} onChange={(e) => setPostDraft({ ...postDraft, scheduledDate: e.target.value })} />
                  </div>
                </div>
                <div className="row" style={{ marginTop: 16 }}>
                  <button className="btn primary" onClick={async () => { const ok = await savePost(postDraft); if (ok) setPostDraft(null); }}>Save post</button>
                  <button className="btn" onClick={() => copyText(copyKey, fullCaption)}>{copiedKey === copyKey ? "✓ Copied" : "Copy caption"}</button>
                  <button className="btn" onClick={() => setPostDraft(null)}>Cancel</button>
                  {posts.some((p) => p.id === postDraft.id) && (
                    <button className="btn danger" onClick={() => deletePost(postDraft)}>Delete</button>
                  )}
                </div>
              </section>
            );
          })()}

          <p className="meta" style={{ marginTop: 12 }}>
            {sortedPosts.length} post{sortedPosts.length === 1 ? "" : "s"} · {posts.filter((p) => p.status === "Ready").length} ready · {posts.filter((p) => p.status === "Posted").length} posted
          </p>
          {loaded && sortedPosts.length === 0 && !postDraft && (
            <div className="empty">
              <p>No posts planned yet. Open any item and tap “Create post”, or start a blank one above.</p>
            </div>
          )}
          {sortedPosts.map((p) => (
            <article className="card" key={p.id} onClick={() => { setPostDraft(p); window.scrollTo({ top: 0, behavior: "smooth" }); }} style={{ cursor: "pointer" }}>
              {p.photoUrl && (
                <div className="photos">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.photoUrl} alt={p.itemTitle || "Post photo"} className="hero" />
                </div>
              )}
              <div>
                <span className={`pill${p.status === "Posted" ? " sold" : ""}`}>{p.status}</span>
                {p.scheduledDate && <span className="pill">{p.scheduledDate}</span>}
              </div>
              <h3>{p.itemTitle || p.caption.split("\n")[0] || "Untitled post"}</h3>
              {p.caption && <p className="desc">{p.caption.split("\n").slice(0, 2).join(" ")}</p>}
              {p.hashtags && <p className="meta">{p.hashtags}</p>}
            </article>
          ))}
        </section>
      ) : tab === "photos" ? (
        <section>
          <h2>Photo library</h2>
          <p className="meta">
            Bulk-upload your shoot photos here, then pick them when you add each item — no typing on shoot day.
            Photos are resized to a max of 1600px before upload so they stay light.
          </p>
          {libraryMissing && (
            <div className="banner error">
              The photo library table is not in Supabase yet. Re-run <code>supabase/schema.sql</code> in the
              Supabase SQL Editor, then reload this page.
            </div>
          )}
          <label>Upload photos</label>
          <input type="file" accept="image/*" multiple onChange={(e) => { handleLibraryFiles(e.target.files); e.target.value = ""; }} />
          {uploadingLibrary && <p>Uploading photos…</p>}
          <p className="meta" style={{ marginTop: 12 }}>
            {library.length} photo{library.length === 1 ? "" : "s"} in the library · {unusedLibraryCount} not yet used on an item
          </p>
          {loaded && library.length === 0 && !uploadingLibrary && (
            <div className="empty">
              <p>No photos in the library yet. Upload a batch above — for example, everything from tomorrow&apos;s shoot.</p>
            </div>
          )}
          <div className="lib-grid">
            {library.map((p) => {
              const used = usedPhotoUrls.has(p.url);
              return (
                <span key={p.id} className="lib-thumb" style={{ cursor: "default" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt="Library photo" />
                  {used && <span className="lib-badge">Used</span>}
                  <button className="btn small danger lib-delete" onClick={() => deleteLibraryPhoto(p)} title="Remove from library">✕</button>
                </span>
              );
            })}
          </div>
        </section>
      ) : (
        <section>
          <div className="search">
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search your stock…" aria-label="Search stock" />
          </div>
          <div className="chips">
            {CHIPS.map((c) => (
              <button key={c.id} className={`chip${chip === c.id ? " active" : ""}`} onClick={() => setChip(c.id)}>
                {c.label}{c.id === "needs-photo" && dashboard.needsPhoto > 0 ? ` (${dashboard.needsPhoto})` : ""}{c.id === "to-list" && dashboard.toList > 0 ? ` (${dashboard.toList})` : ""}{c.id === "stale" && dashboard.staleCount > 0 ? ` (${dashboard.staleCount})` : ""}
              </button>
            ))}
          </div>
          <div className="toolbar-mini">
            <label htmlFor="cat" style={{ margin: 0 }}>Category</label>
            <select id="cat" value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
              <option value="All">All</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <label htmlFor="sort" style={{ margin: 0 }}>Sort</label>
            <select id="sort" value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="newest">Newest first</option>
              <option value="oldest-listed">Oldest listed first</option>
              <option value="highest-profit">Highest profit first</option>
            </select>
            <span>{visible.length} item{visible.length === 1 ? "" : "s"}</span>
          </div>

          {!loaded && <p>Loading…</p>}

          {loaded && items.length === 0 && !showForm && (
            <div className="empty">
              <h2>Your inventory is empty</h2>
              <p>Add your first item, or load the two sample finds so you can see the layout.</p>
              <div className="row" style={{ justifyContent: "center" }}>
                <button className="btn primary" onClick={openAdd}>+ Add first item</button>
                <button className="btn" onClick={loadSamples}>Load 2 sample items</button>
              </div>
              <p style={{ fontSize: 13 }}>Samples: Ice-Busters sno-cone maker ($20) and 5 vintage Coca-Cola Yo Yos ($25). Clearly marked as samples, and deletable.</p>
            </div>
          )}

          {loaded && visible.length === 0 && items.length > 0 && (
            <div className="empty"><p>No items match those filters. Try clearing the search or filters.</p></div>
          )}

          <div className="grid">
            {visible.map((item) => {
              const stale = isStale(item);
              const listedDays = daysListed(item);
              return (
                <article className="card" key={item.id} onClick={() => { setSelectedId(item.id); setActivePlatform("eBay"); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                  {item.photos.length > 0 && (
                    <div className="photos">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={item.photos[0]} alt={item.title} className="hero" />
                    </div>
                  )}
                  <div>
                    <span className={`pill${item.status === "Sold" ? " sold" : ""}`}>{stageLabel(item)}</span>
                    {item.isSample && <span className="pill sample">Sample</span>}
                    {stale && <span className="pill stale">Stale — listed {listedDays} days</span>}
                  </div>
                  <h3>{item.title}</h3>
                  <p className="price-line">Paid {aud(item.cost)} · Asking {aud(item.askingPrice)}</p>
                  {item.description && <p className="desc">{item.description}</p>}
                  <p className="meta">
                    {[item.eraBrand, item.condition, item.category].filter(Boolean).join(" · ")}
                  </p>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <footer>
        <p>
          Nice Find inventory · Goal: sell $50,000 of stock (target pace {aud(WEEKLY_PACE)} a week).
          This app does <strong>not</strong> auto-post to Facebook Marketplace, Depop or Instagram — copy the generated
          description or caption into each platform and tick the status off here. eBay drafts are only created when you tap
          “Send to eBay (draft)”, and nothing goes live on eBay until you tap “Publish on eBay”.
          {" "}<a href="/api/logout">Lock app</a>
        </p>
      </footer>
    </main>
  );
}
