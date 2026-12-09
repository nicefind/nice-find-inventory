"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  ExternalLink,
  ImagePlus,
  Info,
  Pencil,
  Plus,
  Search,
  Star,
  Tag,
  Trash2,
  TrendingUp,
  TriangleAlert,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { AppSidebar, type QueueChip, type SidebarTab } from "@/components/app-sidebar";
import { MobileNav } from "@/components/mobile-nav";
import { SiteHeader } from "@/components/site-header";
import { ShootFlow } from "@/components/shoot/shoot-flow";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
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

interface ConfirmState {
  title: string;
  description: string;
  actionLabel: string;
  action: () => void;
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
  const [tab, setTab] = useState<"stock" | "photos" | "social" | "dashboard" | "shoot">("dashboard");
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
  // Snapshot of the draft as it was when the form opened, so closing the
  // modal (Escape / outside tap / X / Cancel) can ask before discarding
  // unsaved changes instead of silently dropping them.
  const [formBaseline, setFormBaseline] = useState("");
  const formDirty = showForm && JSON.stringify(draft) !== formBaseline;
  const [showMore, setShowMore] = useState(false);
  const [showSell, setShowSell] = useState(false);
  const [uploading, setUploading] = useState(false);
  // One confirm dialog for every destructive action (delete, publish, $0 price).
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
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
    const listedCount = items.filter((i) => i.status === "Listed").length;
    const watchingCount = items.filter((i) => i.status === "Watching").length;
    // Sales by calendar month, last 6 months (real sold dates only — no
    // invented history, so early months may legitimately be $0).
    const monthlySold: { label: string; total: number }[] = [];
    const now = new Date();
    for (let back = 5; back >= 0; back--) {
      const d = new Date(now.getFullYear(), now.getMonth() - back, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const label = d.toLocaleString("en-AU", { month: "short" });
      monthlySold.push({
        label,
        total: sold
          .filter((i) => i.soldDate && i.soldDate.startsWith(key))
          .reduce((s, i) => s + (i.soldPrice || 0), 0),
      });
    }
    // Unsold stock by category: count + asking value.
    const byCategory = CATEGORIES.map((c) => {
      const cat = items.filter((i) => i.category === c && i.status !== "Sold");
      return {
        category: c,
        count: cat.length,
        value: cat.reduce((s, i) => s + (i.askingPrice || 0), 0),
      };
    }).filter((c) => c.count > 0);
    // Where listed stock actually sits, per platform.
    const byPlatform = PLATFORM_NAMES.map((p) => ({
      platform: p,
      count: items.filter((i) => i.platforms[p]?.status === "Listed").length,
    }));
    const staleItems = items
      .filter((i) => isStale(i))
      .sort((a, b) => (daysListed(b) ?? 0) - (daysListed(a) ?? 0))
      .slice(0, 5);
    const needsPhotoItems = items
      .filter((i) => i.status === "To photograph")
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .slice(0, 5);
    const recentSold = [...sold]
      .sort((a, b) => (b.soldDate || "").localeCompare(a.soldDate || ""))
      .slice(0, 5);
    const weeksToGo = totalSold >= GOAL ? 0 : Math.ceil((GOAL - totalSold) / WEEKLY_PACE);
    const pacePct = Math.min(100, (soldThisWeek / WEEKLY_PACE) * 100);
    const marginPct = totalSold > 0 ? (profit / totalSold) * 100 : 0;
    return {
      totalStockCost, totalListedValue, totalSold, soldThisWeek, profit, staleCount,
      soldCount: sold.length, needsPhoto, toList, listedCount, watchingCount,
      monthlySold, byCategory, byPlatform, staleItems, needsPhotoItems, recentSold,
      weeksToGo, pacePct, marginPct,
    };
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

  const listedItemsCount = items.filter((i) => i.status === "Listed").length;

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

  async function doSaveForm() {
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
      closeForm();
      setDraft(emptyItem());
      toast.success("Item saved");
    }
  }

  async function handleSaveForm() {
    if (!draft.title.trim()) {
      setError("Give the item a title first.");
      return;
    }
    // A $0 asking price is almost always a forgotten field, not a free item.
    if (draft.askingPrice === 0 && draft.status !== "Sold") {
      setConfirm({
        title: "Asking price is $0",
        description: "Save this item with a $0 asking price?",
        actionLabel: "Save anyway",
        action: () => {
          void doSaveForm();
        },
      });
      return;
    }
    await doSaveForm();
  }

  function handleDelete(id: string, title: string) {
    setConfirm({
      title: `Delete “${title}”?`,
      description: "This cannot be undone.",
      actionLabel: "Delete",
      action: () => {
        void doDelete(id);
      },
    });
  }

  async function doDelete(id: string) {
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
    toast.success("Item deleted");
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
    if (ok) {
      setSelectedId(item.id);
      toast.success("Marked as sold");
    }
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
      toast.success("Draft sent to eBay — not live yet");
    } catch {
      setEbayMsg("Could not reach the app — check your connection and try again.");
    } finally {
      setEbayBusy(false);
    }
  }

  /** Publish the eBay draft — the one step that makes the listing live.
   *  Only ever runs from an explicit tap, after a confirm. */
  function publishEbay(item: Item) {
    setConfirm({
      title: "Publish on eBay?",
      description: `Publish this draft on eBay at ${aud(item.askingPrice)}? Buyers will see it straight away.`,
      actionLabel: "Publish on eBay",
      action: () => {
        void doPublishEbay(item);
      },
    });
  }

  async function doPublishEbay(item: Item) {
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
      toast.success("Published on eBay");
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

  /** Prepend photos to the library (used by the Shoot Flow's batch upload). */
  function addLibraryPhotos(photos: LibraryPhoto[]) {
    setLibrary((prev) => [...photos, ...prev]);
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
    if (added.length > 0) {
      setLibrary((prev) => [...added, ...prev]);
      toast.success(`${added.length} photo${added.length === 1 ? "" : "s"} added to the library`);
    }
    setUploadingLibrary(false);
  }

  /** Remove a photo from the library. If an item already uses it, only the
   * library entry is removed — the file stays so the item keeps its photo. */
  function deleteLibraryPhoto(photo: LibraryPhoto) {
    const used = usedPhotoUrls.has(photo.url);
    setConfirm({
      title: "Remove this photo from the library?",
      description: used
        ? "This photo is used on an item. Remove it from the library? The item keeps its copy."
        : "This cannot be undone.",
      actionLabel: "Remove",
      action: () => {
        void doDeleteLibraryPhoto(photo, used);
      },
    });
  }

  async function doDeleteLibraryPhoto(photo: LibraryPhoto, used: boolean) {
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
    toast.success("Photo removed from the library");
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

  function deletePost(post: SocialPost) {
    setConfirm({
      title: "Delete this post draft?",
      description: post.itemTitle ? `For “${post.itemTitle}”. This cannot be undone.` : "This cannot be undone.",
      actionLabel: "Delete",
      action: () => {
        void doDeletePost(post);
      },
    });
  }

  async function doDeletePost(post: SocialPost) {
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
    toast.success("Post deleted");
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

  async function copyText(text: string) {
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
    toast.success("Copied to clipboard");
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
    const item = emptyItem();
    setDraft(item);
    setFormBaseline(JSON.stringify(item));
    setEditingId(null);
    setShowMore(false);
    setShowSell(false);
    setError("");
    setShowForm(true);
    setSelectedId(null);
  }

  function openEdit(item: Item) {
    setDraft(item);
    setFormBaseline(JSON.stringify(item));
    setEditingId(item.id);
    // Folded sections open automatically when they already have data.
    setShowMore(Boolean(item.eraBrand || item.condition || item.completeness || item.source || item.dateBought || item.pickupLocation || item.priceNotes || item.category !== "Other Vintage"));
    setShowSell(Boolean(item.soldPrice || item.soldDate || item.postage || item.fees || item.status === "Sold"));
    setError("");
    setShowForm(true);
    setSelectedId(null);
  }

  /** Close the form outright (used after a save, or after confirming a discard). */
  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setFormBaseline("");
  }

  /** Close the form, asking first if there are unsaved changes. This is the
   *  single path for Escape / outside tap / X / Cancel, so dismissing the
   *  modal can no longer silently drop a half-filled item. */
  function requestCloseForm() {
    if (formDirty) {
      setConfirm({
        title: "Discard unsaved changes?",
        description: "You’ve made changes to this item that aren’t saved yet.",
        actionLabel: "Discard changes",
        action: () => {
          closeForm();
        },
      });
      return;
    }
    closeForm();
  }

  function jumpToChip(c: Chip) {
    // Clear search/category so the queue is not hidden behind a stale filter.
    setSearch("");
    setCatFilter("All");
    setChip(c);
    setTab("stock");
    setSelectedId(null);
    setShowForm(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /** Open an item's detail from a dashboard row. */
  function openItem(id: string) {
    setSelectedId(id);
    setActivePlatform("eBay");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleTabChange(v: string | null) {
    if (!v) return;
    if (v === "stock") {
      setTab("stock");
      setSelectedId(null);
    } else if (v === "photos") {
      setTab("photos");
      setSelectedId(null);
    } else if (v === "social") {
      setTab("social");
      setSelectedId(null);
      setPostDraft(null);
    } else if (v === "shoot") {
      setTab("shoot");
      setSelectedId(null);
    } else if (v === "dashboard") {
      setTab("dashboard");
      setSelectedId(null);
    }
  }

  const progressPct = Math.min(100, (dashboard.totalSold / GOAL) * 100);
  const maxMonthly = Math.max(...dashboard.monthlySold.map((m) => m.total), 1);
  const maxCategoryValue = Math.max(...dashboard.byCategory.map((c) => c.value), 1);
  const maxPlatformCount = Math.max(...dashboard.byPlatform.map((p) => p.count), 1);
  const selected = selectedId ? items.find((i) => i.id === selectedId) || null : null;

  const viewTitle = selected
    ? selected.title
    : tab === "dashboard"
      ? "Dashboard"
      : tab === "stock"
        ? "Stock"
        : tab === "photos"
          ? "Photo library"
          : tab === "shoot"
            ? "Shoot flow"
            : "Social — Instagram posts";
  const viewDescription = selected
    ? [selected.eraBrand, selected.condition, selected.category].filter(Boolean).join(" · ")
    : tab === "dashboard"
      ? `Sold ${aud(dashboard.totalSold)} of $50,000 · ${progressPct.toFixed(1)}% there`
      : tab === "stock"
        ? `${items.length} items · ${dashboard.listedCount} listed`
        : tab === "photos"
          ? `${library.length} photos · ${unusedLibraryCount} unused`
          : tab === "shoot"
            ? "Shoot a batch, hand it over, approve, post"
            : `${sortedPosts.length} posts · ${readyPostsCount} ready`;

  return (
    <SidebarProvider
      style={
        {
          "--sidebar-width": "calc(var(--spacing) * 72)",
          "--header-height": "calc(var(--spacing) * 12)",
        } as CSSProperties
      }
    >
      <AppSidebar
        tab={tab as SidebarTab}
        onNavigate={(next) => handleTabChange(next)}
        onQueue={(chip: QueueChip) => jumpToChip(chip)}
        photoCount={unusedLibraryCount}
        readyPosts={readyPostsCount}
        needsPhoto={dashboard.needsPhoto}
        toList={dashboard.toList}
        staleCount={dashboard.staleCount}
        totalSold={dashboard.totalSold}
        goalPct={progressPct}
      />
      <SidebarInset>
        <SiteHeader title={viewTitle} description={viewDescription} onAdd={openAdd} />
        <main className="flex flex-1 flex-col px-4 lg:px-6">

      {/* Slim goal strip on every tab except the dashboard itself, where
          the goal hero below carries the same numbers in full. */}
      {tab !== "dashboard" && (
        <>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
            <span className="text-base font-semibold">{aud(dashboard.totalSold)} sold</span>
            <span className="text-muted-foreground">
              of $50,000 · {progressPct.toFixed(1)}% · {aud(GOAL - dashboard.totalSold)} to go
            </span>
            <span className="text-muted-foreground">· target pace {aud(WEEKLY_PACE)} / week</span>
          </div>
          <Progress value={progressPct} className="mt-2 h-2" />
        </>
      )}

      {/* Navigation now lives in the sidebar (desktop) and the bottom nav (phone). */}

      {isSupabaseConfigured ? (
        <Alert className="mt-4">
          <Info className="size-4" />
          <AlertTitle>Connected to Supabase</AlertTitle>
          <AlertDescription>Items and photos sync across devices.</AlertDescription>
        </Alert>
      ) : (
        <Alert className="mt-4">
          <Info className="size-4" />
          <AlertTitle>Local demo mode — connect Supabase to sync</AlertTitle>
          <AlertDescription>
            Items are saved in this browser only for now. Add your Supabase URL and anon key to .env.local (see
            README) and redeploy to sync everywhere.
          </AlertDescription>
        </Alert>
      )}
      {error && !showForm && (
        <Alert variant="destructive" className="mt-4">
          <TriangleAlert className="size-4" />
          <AlertTitle>Something went wrong</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {dashboard.staleCount > 0 && tab === "dashboard" && (
        <Alert variant="destructive" className="mt-4">
          <TriangleAlert className="size-4" />
          <AlertTitle>Stale stock</AlertTitle>
          <AlertDescription>
            {dashboard.staleCount} item{dashboard.staleCount === 1 ? " is" : "s are"} stale — listed 30+ days
            ago. Consider a price drop, new photos, or relisting.
          </AlertDescription>
        </Alert>
      )}

      <Dialog
        open={showForm}
        onOpenChange={(open) => {
          if (!open) requestCloseForm();
        }}
      >
        <DialogContent className="flex max-h-[92dvh] w-full max-w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-h-[90vh] sm:max-w-2xl">
          <DialogHeader className="shrink-0 border-b px-6 py-4">
            <DialogTitle>{editingId ? "Edit item" : "Add item"}</DialogTitle>
          </DialogHeader>
          <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto px-6 py-4">
            {error && (
              <Alert variant="destructive">
                <TriangleAlert className="size-4" />
                <AlertTitle>Something went wrong</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <div className="grid gap-2">
              <Label htmlFor="item-title">Title *</Label>
              <Input
                id="item-title"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="e.g. Vintage ICE-BUSTERS Sno-Cone Maker"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="item-photos">Photos</Label>
              <Input
                id="item-photos"
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => {
                  void handlePhotoFiles(e.target.files);
                  // Reset so picking the same file again (e.g. after
                  // removing it below) fires onChange again.
                  e.target.value = "";
                }}
              />
              {uploading && <p className="text-sm text-muted-foreground">Uploading photos…</p>}
            </div>
            {library.length > 0 && (
              <div>
                <Button variant="outline" size="sm" onClick={() => setShowLibraryPicker((v) => !v)}>
                  {showLibraryPicker ? "Hide library" : `Pick from library (${unusedLibraryCount} unused)`}
                </Button>
              </div>
            )}
            {showLibraryPicker && (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
                {library.map((p) => {
                  const inDraft = draft.photos.includes(p.url);
                  const used = usedPhotoUrls.has(p.url);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={cn(
                        "relative overflow-hidden rounded-lg border transition",
                        inDraft ? "ring-2 ring-primary ring-offset-2" : "hover:border-foreground/40",
                      )}
                      onClick={() => {
                        if (inDraft) {
                          setDraft({ ...draft, photos: draft.photos.filter((u) => u !== p.url) });
                        } else {
                          setDraft({ ...draft, photos: [...draft.photos, p.url] });
                        }
                      }}
                      title={
                        inDraft
                          ? "Tap to remove from this item"
                          : used
                            ? "Already used on an item — tap to add anyway"
                            : "Tap to add to this item"
                      }
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.url} alt="Library photo" loading="lazy" className="aspect-square w-full object-cover" />
                      {inDraft && (
                        <Badge className="absolute top-1 right-1">
                          <Check className="size-3" /> Added
                        </Badge>
                      )}
                      {!inDraft && used && (
                        <Badge variant="secondary" className="absolute top-1 right-1">
                          Used
                        </Badge>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
            {draft.photos.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {draft.photos.map((p, i) => (
                  <span key={i} className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p} alt={`Photo ${i + 1}`} className="h-20 w-20 rounded-lg border object-cover" />
                    {i === 0 && <Badge className="absolute top-1 left-1">First</Badge>}
                    <Button
                      variant="destructive"
                      size="icon-sm"
                      className="absolute top-1 right-1"
                      onClick={() => setDraft({ ...draft, photos: draft.photos.filter((_, j) => j !== i) })}
                      title="Remove photo"
                      aria-label={`Remove photo ${i + 1}`}
                    >
                      <X />
                    </Button>
                    <span className="absolute bottom-1 left-1 flex gap-1">
                      <Button
                        variant="secondary"
                        size="icon-sm"
                        disabled={i === 0}
                        onClick={() => moveDraftPhoto(i, -1)}
                        title="Move earlier"
                        aria-label={`Move photo ${i + 1} earlier`}
                      >
                        <ChevronLeft />
                      </Button>
                      <Button
                        variant="secondary"
                        size="icon-sm"
                        disabled={i === draft.photos.length - 1}
                        onClick={() => moveDraftPhoto(i, 1)}
                        title="Move later"
                        aria-label={`Move photo ${i + 1} later`}
                      >
                        <ChevronRight />
                      </Button>
                      {i !== 0 && (
                        <Button
                          variant="secondary"
                          size="icon-sm"
                          onClick={() => moveDraftPhoto(i, "first")}
                          title="Make first photo"
                          aria-label={`Make photo ${i + 1} the first photo`}
                        >
                          <Star />
                        </Button>
                      )}
                    </span>
                  </span>
                ))}
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="item-cost">Paid (AUD)</Label>
                <Input
                  id="item-cost"
                  type="number"
                  min="0"
                  step="0.01"
                  value={draft.cost}
                  onChange={(e) => setDraft({ ...draft, cost: Number(e.target.value) })}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="item-price">Asking price (AUD)</Label>
                <Input
                  id="item-price"
                  type="number"
                  min="0"
                  step="0.01"
                  value={draft.askingPrice}
                  onChange={(e) =>
                    setDraft({ ...draft, askingPrice: e.target.value === "" ? 0 : Number(e.target.value) })
                  }
                />
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="item-desc">Description</Label>
              <Textarea
                id="item-desc"
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                placeholder="The description everything else is generated from."
              />
            </div>

            <Accordion
              value={[...(showMore ? ["more"] : []), ...(showSell ? ["sell"] : [])]}
              onValueChange={(v) => {
                setShowMore(v.includes("more"));
                setShowSell(v.includes("sell"));
              }}
              className="border-t"
            >
              <AccordionItem value="more">
                <AccordionTrigger>More details</AccordionTrigger>
                <AccordionContent className="grid gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="item-category">Category</Label>
                    <Select
                      value={draft.category}
                      onValueChange={(v) => setDraft({ ...draft, category: v as Category })}
                    >
                      <SelectTrigger id="item-category" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CATEGORIES.map((c) => (
                          <SelectItem key={c} value={c}>
                            {c}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="item-era">Era / brand</Label>
                    <Input
                      id="item-era"
                      value={draft.eraBrand}
                      onChange={(e) => setDraft({ ...draft, eraBrand: e.target.value })}
                      placeholder="e.g. 1985 Lanard Toys"
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="item-condition">Condition</Label>
                    <Input
                      id="item-condition"
                      value={draft.condition}
                      onChange={(e) => setDraft({ ...draft, condition: e.target.value })}
                      placeholder="e.g. Used (like new)"
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="item-completeness">Completeness notes</Label>
                    <Textarea
                      id="item-completeness"
                      value={draft.completeness}
                      onChange={(e) => setDraft({ ...draft, completeness: e.target.value })}
                      placeholder="Box, instructions, parts included / missing…"
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="item-source">Source</Label>
                    <Input
                      id="item-source"
                      value={draft.source}
                      onChange={(e) => setDraft({ ...draft, source: e.target.value })}
                      placeholder="e.g. Facebook Marketplace"
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="item-bought">Date bought</Label>
                    <Input
                      id="item-bought"
                      type="date"
                      value={draft.dateBought}
                      onChange={(e) => setDraft({ ...draft, dateBought: e.target.value })}
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="item-pickup">Pickup location</Label>
                    <Input
                      id="item-pickup"
                      value={draft.pickupLocation}
                      onChange={(e) => setDraft({ ...draft, pickupLocation: e.target.value })}
                      placeholder="e.g. Modbury Heights, Adelaide"
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="item-notes">Price / comp notes</Label>
                    <Textarea
                      id="item-notes"
                      value={draft.priceNotes}
                      onChange={(e) => setDraft({ ...draft, priceNotes: e.target.value })}
                      placeholder="Sold comps, resale estimates, what to check…"
                    />
                  </div>
                  {draft.status === "Sold" ? (
                    <p className="text-sm text-muted-foreground">
                      Sold — platform listings are hidden for sold items. Change the overall status back to
                      Listed to edit them.
                    </p>
                  ) : (
                    <>
                      <h3 className="text-sm font-semibold">Platform listings</h3>
                      {PLATFORM_NAMES.map((p) => (
                        <div key={p} className="rounded-lg border p-3">
                          <h4 className="text-sm font-semibold">
                            {p === "Marketplace" ? "Facebook Marketplace" : p}
                          </h4>
                          <div className="mt-2 grid gap-4 sm:grid-cols-2">
                            <div className="grid gap-2">
                              <Label>Status</Label>
                              <Select
                                value={draft.platforms[p].status}
                                onValueChange={(v) =>
                                  setDraft({
                                    ...draft,
                                    platforms: {
                                      ...draft.platforms,
                                      [p]: { ...draft.platforms[p], status: v as PlatformStatus },
                                    },
                                  })
                                }
                              >
                                <SelectTrigger className="w-full">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {PLATFORM_STATUSES.map((s) => (
                                    <SelectItem key={s} value={s}>
                                      {s}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            <div className="grid gap-2">
                              <Label>Listed date</Label>
                              <Input
                                type="date"
                                value={draft.platforms[p].listedDate}
                                onChange={(e) =>
                                  setDraft({
                                    ...draft,
                                    platforms: {
                                      ...draft.platforms,
                                      [p]: { ...draft.platforms[p], listedDate: e.target.value },
                                    },
                                  })
                                }
                              />
                            </div>
                          </div>
                          <div className="mt-4 grid gap-2">
                            <Label>Listing URL</Label>
                            <Input
                              value={draft.platforms[p].url}
                              onChange={(e) =>
                                setDraft({
                                  ...draft,
                                  platforms: {
                                    ...draft.platforms,
                                    [p]: { ...draft.platforms[p], url: e.target.value },
                                  },
                                })
                              }
                              placeholder="https://…"
                            />
                          </div>
                        </div>
                      ))}
                    </>
                  )}
                </AccordionContent>
              </AccordionItem>
              <AccordionItem value="sell">
                <AccordionTrigger>When it sells</AccordionTrigger>
                <AccordionContent className="grid gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="item-status">Overall status</Label>
                    <Select
                      value={draft.status}
                      onValueChange={(v) => {
                        const nextStatus = v as ItemStatus;
                        setDraft({
                          ...draft,
                          status: nextStatus,
                          soldDate:
                            nextStatus === "Sold" && !draft.soldDate ? todayLocal() : draft.soldDate,
                        });
                      }}
                    >
                      <SelectTrigger id="item-status" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ITEM_STATUSES.map((s) => (
                          <SelectItem key={s} value={s}>
                            {STATUS_LABELS[s]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="grid gap-2">
                      <Label htmlFor="item-sold-price">Sold price (AUD)</Label>
                      <Input
                        id="item-sold-price"
                        type="number"
                        min="0"
                        step="0.01"
                        value={draft.soldPrice}
                        onChange={(e) => setDraft({ ...draft, soldPrice: Number(e.target.value) })}
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="item-sold-date">Sold date</Label>
                      <Input
                        id="item-sold-date"
                        type="date"
                        value={draft.soldDate}
                        onChange={(e) => setDraft({ ...draft, soldDate: e.target.value })}
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="item-postage">Postage (AUD)</Label>
                      <Input
                        id="item-postage"
                        type="number"
                        min="0"
                        step="0.01"
                        value={draft.postage}
                        onChange={(e) => setDraft({ ...draft, postage: Number(e.target.value) })}
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="item-fees">Fees (AUD)</Label>
                      <Input
                        id="item-fees"
                        type="number"
                        min="0"
                        step="0.01"
                        value={draft.fees}
                        onChange={(e) => setDraft({ ...draft, fees: Number(e.target.value) })}
                      />
                    </div>
                  </div>
                </AccordionContent>
              </AccordionItem>
            </Accordion>

          </div>
          <DialogFooter className="mx-0 mb-0 shrink-0">
            <Button variant="outline" onClick={requestCloseForm}>
              Cancel
            </Button>
            <Button onClick={handleSaveForm}>{editingId ? "Save changes" : "Add item"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {selected ? (
        <section className="mx-auto mt-6 w-full max-w-4xl">
          <Button variant="ghost" size="sm" onClick={() => setSelectedId(null)}>
            <ArrowLeft /> Back to stock
          </Button>
          {selected.photos.length > 0 && (
            <div className="mt-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={selected.photos[0]}
                alt={selected.title}
                className="max-h-[420px] w-full rounded-lg border bg-muted object-contain"
              />
              {selected.photos.length > 1 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {selected.photos.slice(1).map((p, i) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={i}
                      src={p}
                      alt={`${selected.title} photo ${i + 2}`}
                      className="h-20 w-20 rounded-lg border object-cover"
                    />
                  ))}
                </div>
              )}
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <Badge variant={selected.status === "Sold" ? "default" : "secondary"}>{stageLabel(selected)}</Badge>
            <Badge variant="outline">{selected.category}</Badge>
            {selected.isSample && <Badge variant="outline">Sample</Badge>}
            {isStale(selected) && (
              <Badge className="bg-amber-100 text-amber-900 hover:bg-amber-100 dark:bg-amber-950 dark:text-amber-200 dark:hover:bg-amber-950">
                Stale — listed {daysListed(selected)} days
              </Badge>
            )}
          </div>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight">{selected.title}</h2>
          <p className="mt-1 text-sm font-medium">
            Paid {aud(selected.cost)} · Asking {aud(selected.askingPrice)}
            {selected.status === "Sold" ? ` · Sold ${aud(selected.soldPrice)}` : ""}
          </p>
          {selected.description && (
            <p className="mt-3 text-sm whitespace-pre-wrap">{selected.description}</p>
          )}
          <p className="mt-3 text-sm text-muted-foreground">
            {[selected.eraBrand, selected.condition, selected.category].filter(Boolean).join(" · ")}
          </p>
          {selected.completeness && (
            <p className="mt-1 text-sm text-muted-foreground">Completeness: {selected.completeness}</p>
          )}
          {selected.priceNotes && (
            <p className="mt-1 text-sm text-muted-foreground">Notes: {selected.priceNotes}</p>
          )}

          {selected.status === "Sold" ? (
            <Card className="mt-4 bg-muted/50">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Sold</CardTitle>
              </CardHeader>
              <CardContent className="text-sm">
                <p>
                  <strong>Sold for {aud(selected.soldPrice)}</strong>
                  {selected.soldDate ? ` · ${selected.soldDate}` : ""}
                  {(() => {
                    const soldOn = PLATFORM_NAMES.filter((p) => selected.platforms[p].status === "Sold");
                    return soldOn.length > 0 ? ` · via ${soldOn.join(", ")}` : "";
                  })()}
                </p>
                <p className="mt-1 text-muted-foreground">
                  Paid {aud(selected.cost)} · Profit {aud(realisedProfit(selected))}
                  {selected.postage > 0 || selected.fees > 0 ? ` (postage ${aud(selected.postage)} · fees ${aud(selected.fees)})` : " · no postage or fees"}
                </p>
              </CardContent>
            </Card>
          ) : (
            <>
              <h3 className="mt-6 text-base font-semibold">Sell it</h3>
              <Tabs value={activePlatform} onValueChange={(v) => setActivePlatform(v as PlatformName)} className="mt-2">
                <TabsList variant="line" className="w-full overflow-x-auto">
                  {PLATFORM_NAMES.map((p) => (
                    <TabsTrigger key={p} value={p}>
                      {p === "Marketplace" ? "Facebook Marketplace" : p}
                      <Badge variant="secondary" className="ml-1">
                        {selected.platforms[p].status}
                      </Badge>
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
              {(() => {
                const p = activePlatform;
                const info = selected.platforms[p];
                const text = platformDescription(p, selected);
                return (
                  <Card className="mt-4">
                    <CardContent className="grid gap-4 pt-6">
                      <p className="text-xs text-muted-foreground">{platformHint(p)}</p>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                          <Label>Status</Label>
                          <Select
                            value={info.status}
                            onValueChange={(v) => updatePlatform(selected, p, { status: v as PlatformStatus })}
                          >
                            <SelectTrigger className="w-full">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {PLATFORM_STATUSES.map((s) => (
                                <SelectItem key={s} value={s}>
                                  {s}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="grid gap-2">
                          <Label>Listed date</Label>
                          <Input
                            type="date"
                            value={info.listedDate}
                            onChange={(e) => updatePlatform(selected, p, { listedDate: e.target.value })}
                          />
                        </div>
                      </div>
                      <div className="grid gap-2">
                        <Label>Listing URL</Label>
                        <Input
                          value={info.url}
                          onChange={(e) => updatePlatform(selected, p, { url: e.target.value })}
                          placeholder="https://…"
                        />
                      </div>
                      <pre className="max-h-[220px] overflow-auto rounded-lg border bg-muted p-3 font-sans text-[13px] whitespace-pre-wrap break-words">
                        {text}
                      </pre>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button variant="outline" size="sm" onClick={() => copyText(text)}>
                          <Copy /> Copy {p} description
                        </Button>
                        {info.url && (
                          <a
                            href={info.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                          >
                            Open listing <ExternalLink className="size-3.5" />
                          </a>
                        )}
                      </div>
                      {p === "eBay" && (
                        <div className="border-t pt-4">
                          <h4 className="text-sm font-semibold">eBay listing</h4>
                          {ebayStatus === null ? (
                            <p className="mt-1 text-xs text-muted-foreground">Checking eBay…</p>
                          ) : !ebayStatus.configured ? (
                            <p className="mt-1 text-xs text-muted-foreground">
                              eBay isn’t connected yet. Add the eBay keys in Vercel env vars — see the README,
                              “eBay listing”. Sandbox only for now.
                            </p>
                          ) : !ebayStatus.connected ? (
                            <>
                              <p className="mt-1 text-xs text-muted-foreground">
                                eBay keys are set, but the connection didn’t work
                                {ebayStatus.error ? `: ${ebayStatus.error}` : "."}
                              </p>
                              <div className="mt-2 flex flex-wrap gap-2">
                                <Button
                                  size="sm"
                                  onClick={() => {
                                    window.location.href = "/api/ebay/auth";
                                  }}
                                >
                                  Connect eBay
                                </Button>
                              </div>
                            </>
                          ) : (
                            <>
                              <p className="mt-1 text-xs text-muted-foreground">
                                eBay connected (
                                {ebayStatus.environment === "sandbox"
                                  ? "sandbox — test listings only"
                                  : "production"}
                                ).
                              </p>
                              {selected.ebayDraftStatus === "draft" && selected.ebayOfferId ? (
                                <>
                                  <p className="mt-2 text-sm">
                                    Draft on eBay — offer {selected.ebayOfferId}. Not live yet, buyers can’t see
                                    it.
                                  </p>
                                  {ebayFees ? (
                                    <p className="mt-1 text-sm text-muted-foreground">
                                      eBay fees: about {aud(ebayFees.total)} on a {aud(selected.askingPrice)}{" "}
                                      sale
                                      {ebayFees.lines.length > 0
                                        ? ` (${ebayFees.lines.map((l) => `${l.type}: ${aud(l.value)}`).join(" · ")})`
                                        : ""}
                                      .
                                    </p>
                                  ) : (
                                    <p className="mt-1 text-xs text-muted-foreground">Checking fees…</p>
                                  )}
                                  <div className="mt-3 flex flex-wrap gap-2">
                                    <Button size="sm" disabled={ebayBusy} onClick={() => publishEbay(selected)}>
                                      {ebayBusy ? "Publishing…" : "Publish on eBay"}
                                    </Button>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      disabled={ebayBusy}
                                      onClick={() => sendEbayDraft(selected)}
                                    >
                                      Send a fresh draft
                                    </Button>
                                  </div>
                                </>
                              ) : selected.ebayDraftStatus === "published" ? (
                                <p className="mt-2 text-sm">
                                  Live on eBay — the listing link is in the URL box above.
                                </p>
                              ) : (
                                <>
                                  {!isSupabaseConfigured && (
                                    <p className="text-xs text-muted-foreground">
                                      Set up Supabase first — drafts need it.
                                    </p>
                                  )}
                                  <div className="mt-2 flex flex-wrap gap-2">
                                    <Button
                                      size="sm"
                                      disabled={
                                        ebayBusy ||
                                        !isSupabaseConfigured ||
                                        selected.askingPrice <= 0 ||
                                        selected.photos.filter((u) => u.startsWith("http")).length === 0
                                      }
                                      onClick={() => sendEbayDraft(selected)}
                                    >
                                      {ebayBusy ? "Sending draft…" : "Send to eBay (draft)"}
                                    </Button>
                                  </div>
                                  {selected.askingPrice <= 0 && (
                                    <p className="mt-1 text-xs text-muted-foreground">
                                      Set an asking price first — eBay needs a price.
                                    </p>
                                  )}
                                  {selected.photos.filter((u) => u.startsWith("http")).length === 0 && (
                                    <p className="mt-1 text-xs text-muted-foreground">
                                      Add a photo first — eBay needs a photo link.
                                    </p>
                                  )}
                                </>
                              )}
                              {ebayMsg && <p className="mt-2 text-xs font-medium text-destructive">{ebayMsg}</p>}
                            </>
                          )}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })()}
            </>
          )}

          <div className="sticky bottom-0 mt-6 flex flex-wrap gap-2 border-t bg-background/95 py-3 backdrop-blur">
            <Button variant="outline" onClick={() => openEdit(selected)}>
              <Pencil /> Edit
            </Button>
            <Button variant="outline" onClick={() => createPostFromItem(selected)}>
              <ImagePlus /> Create post
            </Button>
            {selected.status !== "Sold" && (
              <Button onClick={() => markAsSold(selected)}>Mark as sold</Button>
            )}
            <Button variant="destructive" onClick={() => handleDelete(selected.id, selected.title)}>
              <Trash2 /> Delete
            </Button>
          </div>

          {posts.filter((p) => p.itemId === selected.id).length > 0 && (
            <div className="mt-6">
              <h3 className="mb-2 text-base font-semibold">Posts for this item</h3>
              <div className="grid gap-2">
                {posts
                  .filter((p) => p.itemId === selected.id)
                  .map((p) => (
                    <Button
                      key={p.id}
                      variant="outline"
                      className="h-auto w-full justify-between py-3"
                      onClick={() => {
                        setPostDraft(p);
                        setTab("social");
                        setSelectedId(null);
                      }}
                    >
                      <span className="truncate text-left">
                        {p.status === "Posted" ? "✓ " : ""}
                        {p.caption.split("\n")[0] || "Untitled post"}
                      </span>
                      <Badge variant="secondary" className="ml-2 shrink-0">
                        {p.status}
                        {p.scheduledDate ? ` · ${p.scheduledDate}` : ""}
                      </Badge>
                    </Button>
                  ))}
              </div>
            </div>
          )}
        </section>
      ) : tab === "dashboard" ? (
        <section className="mt-6 grid gap-4">
          {/* Goal hero — the whole point of the shop, up top. */}
          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="text-xs uppercase tracking-wide">
                Sold towards the $50,000 goal
              </CardDescription>
              <CardTitle className="text-3xl tabular-nums sm:text-4xl">
                {aud(dashboard.totalSold)}
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 pt-0">
              <Progress value={progressPct} className="h-2.5" aria-label={`${progressPct.toFixed(1)}% of goal`} />
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                <span className="font-medium">{progressPct.toFixed(1)}% there</span>
                <span className="text-muted-foreground">{aud(GOAL - dashboard.totalSold)} to go</span>
                <span className="text-muted-foreground">
                  {dashboard.weeksToGo > 0
                    ? `about ${dashboard.weeksToGo} weeks at the ${aud(WEEKLY_PACE)} / week pace`
                    : "Goal reached"}
                </span>
              </div>
              <div className="grid gap-1 border-t pt-3">
                <div className="flex items-baseline justify-between text-sm">
                  <span className="flex items-center gap-1.5">
                    <TrendingUp className="size-4 text-primary" /> Sold this week
                  </span>
                  <span className="font-semibold tabular-nums">
                    {aud(dashboard.soldThisWeek)}
                    <span className="font-normal text-muted-foreground"> of {aud(WEEKLY_PACE)} pace</span>
                  </span>
                </div>
                <Progress value={dashboard.pacePct} className="h-1.5" aria-label={`${Math.round(dashboard.pacePct)}% of weekly pace`} />
              </div>
            </CardContent>
          </Card>

          {/* KPI cards — every one is a button into the matching stock list. */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
            <Card
              className="cursor-pointer transition-shadow hover:shadow-md"
              onClick={() => jumpToChip("all")}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter") jumpToChip("all");
              }}
            >
              <CardHeader className="pb-2">
                <CardDescription className="text-xs uppercase tracking-wide">Stock cost</CardDescription>
                <CardTitle className="text-2xl tabular-nums">{aud(dashboard.totalStockCost)}</CardTitle>
              </CardHeader>
              <CardContent className="flex items-center justify-between pt-0 text-xs text-muted-foreground">
                <span>
                  cost of {items.filter((i) => i.status !== "Sold").length} unsold item
                  {items.filter((i) => i.status !== "Sold").length === 1 ? "" : "s"}
                </span>
                <ArrowRight className="size-3.5" />
              </CardContent>
            </Card>
            <Card
              className="cursor-pointer transition-shadow hover:shadow-md"
              onClick={() => jumpToChip("listed")}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter") jumpToChip("listed");
              }}
            >
              <CardHeader className="pb-2">
                <CardDescription className="text-xs uppercase tracking-wide">Listed value</CardDescription>
                <CardTitle className="text-2xl tabular-nums">{aud(dashboard.totalListedValue)}</CardTitle>
              </CardHeader>
              <CardContent className="flex items-center justify-between pt-0 text-xs text-muted-foreground">
                <span>asking prices of {dashboard.listedCount} listed item{dashboard.listedCount === 1 ? "" : "s"}</span>
                <ArrowRight className="size-3.5" />
              </CardContent>
            </Card>
            <Card
              className="cursor-pointer transition-shadow hover:shadow-md"
              onClick={() => jumpToChip("sold")}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter") jumpToChip("sold");
              }}
            >
              <CardHeader className="pb-2">
                <CardDescription className="text-xs uppercase tracking-wide">Total sold</CardDescription>
                <CardTitle className="text-2xl tabular-nums">{aud(dashboard.totalSold)}</CardTitle>
              </CardHeader>
              <CardContent className="flex items-center justify-between pt-0 text-xs text-muted-foreground">
                <span>
                  {dashboard.soldCount} sale{dashboard.soldCount === 1 ? "" : "s"}
                  {dashboard.soldCount > 0 ? ` · avg ${aud(dashboard.totalSold / dashboard.soldCount)}` : ""}
                </span>
                <ArrowRight className="size-3.5" />
              </CardContent>
            </Card>
            <Card
              className="cursor-pointer transition-shadow hover:shadow-md"
              onClick={() => jumpToChip("sold")}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter") jumpToChip("sold");
              }}
            >
              <CardHeader className="pb-2">
                <CardDescription className="text-xs uppercase tracking-wide">Sold this week</CardDescription>
                <CardTitle className="text-2xl tabular-nums">{aud(dashboard.soldThisWeek)}</CardTitle>
              </CardHeader>
              <CardContent className="flex items-center justify-between pt-0 text-xs text-muted-foreground">
                <span>sales dated within the last 7 days</span>
                <ArrowRight className="size-3.5" />
              </CardContent>
            </Card>
            <Card
              className="cursor-pointer transition-shadow hover:shadow-md"
              onClick={() => jumpToChip("sold")}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter") jumpToChip("sold");
              }}
            >
              <CardHeader className="pb-2">
                <CardDescription className="text-xs uppercase tracking-wide">Profit</CardDescription>
                <CardTitle className="text-2xl tabular-nums">{aud(dashboard.profit)}</CardTitle>
              </CardHeader>
              <CardContent className="flex items-center justify-between pt-0 text-xs text-muted-foreground">
                <span>
                  on sold items, after postage and fees
                  {dashboard.totalSold > 0 ? ` · ${dashboard.marginPct.toFixed(0)}% margin` : ""}
                </span>
                <ArrowRight className="size-3.5" />
              </CardContent>
            </Card>
            <Card
              className="cursor-pointer transition-shadow hover:shadow-md"
              onClick={() => jumpToChip("stale")}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter") jumpToChip("stale");
              }}
            >
              <CardHeader className="pb-2">
                <CardDescription className="text-xs uppercase tracking-wide">Needs attention</CardDescription>
                <CardTitle className="text-2xl tabular-nums">{dashboard.staleCount}</CardTitle>
              </CardHeader>
              <CardContent className="flex items-center justify-between pt-0 text-xs text-muted-foreground">
                <span>stale — listed 30+ days</span>
                <ArrowRight className="size-3.5" />
              </CardContent>
            </Card>
          </div>

          {/* Sales chart + next up, side by side on desktop. */}
          <div className="grid gap-4 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <CardHeader>
                <CardTitle>Sales — last 6 months</CardTitle>
                <CardDescription>
                  Sold price by sold date. {dashboard.totalSold === 0 ? "Nothing sold yet — the bars fill in as sales land." : ""}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex h-36 items-end gap-2 sm:gap-3" role="img" aria-label={`Sales by month: ${dashboard.monthlySold.map((m) => `${m.label} ${aud(m.total)}`).join(", ")}`}>
                  {dashboard.monthlySold.map((m) => (
                    <div key={m.label} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                      <span className="text-[11px] font-medium tabular-nums">
                        {m.total > 0 ? aud(m.total) : ""}
                      </span>
                      <div
                        className="w-full max-w-10 rounded-t-md bg-primary transition-all"
                        style={{ height: `${Math.max(2, (m.total / maxMonthly) * 100)}%` }}
                        title={`${m.label}: ${aud(m.total)}`}
                      />
                      <span className="text-xs text-muted-foreground">{m.label}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Next up</CardTitle>
                <CardDescription>Tap a queue to open that stock list.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-2 pt-0">
                <Button
                  variant="outline"
                  className="h-auto w-full justify-between py-3"
                  onClick={() => jumpToChip("needs-photo")}
                >
                  <span className="flex items-center gap-2">
                    <Camera className="size-4 text-muted-foreground" /> Needs photo
                  </span>
                  <Badge>{dashboard.needsPhoto}</Badge>
                </Button>
                <Button
                  variant="outline"
                  className="h-auto w-full justify-between py-3"
                  onClick={() => jumpToChip("to-list")}
                >
                  <span className="flex items-center gap-2">
                    <Tag className="size-4 text-muted-foreground" /> Ready to list
                  </span>
                  <Badge>{dashboard.toList}</Badge>
                </Button>
                <Button
                  variant="outline"
                  className="h-auto w-full justify-between py-3"
                  onClick={() => jumpToChip("stale")}
                >
                  <span className="flex items-center gap-2">
                    <Clock className="size-4 text-muted-foreground" /> Stale (30+ days)
                  </span>
                  <Badge variant={dashboard.staleCount > 0 ? "default" : "secondary"}>
                    {dashboard.staleCount}
                  </Badge>
                </Button>
                <Button
                  variant="outline"
                  className="h-auto w-full justify-between py-3"
                  onClick={() => jumpToChip("listed")}
                >
                  <span>Listed now</span>
                  <Badge variant="secondary">{dashboard.listedCount}</Badge>
                </Button>
                <Button
                  variant="outline"
                  className="h-auto w-full justify-between py-3"
                  onClick={() => jumpToChip("all")}
                >
                  <span>Watching</span>
                  <Badge variant="secondary">{dashboard.watchingCount}</Badge>
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* Where the stock sits: by category and by platform. */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Stock by category</CardTitle>
                <CardDescription>Unsold items, by asking value.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 pt-0">
                {dashboard.byCategory.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No unsold stock yet.</p>
                ) : (
                  dashboard.byCategory.map((c) => (
                    <button
                      key={c.category}
                      type="button"
                      className="grid gap-1 text-left"
                      onClick={() => {
                        setCatFilter(c.category);
                        setChip("all");
                        setTab("stock");
                        setSelectedId(null);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      title={`Show ${c.category} in Stock`}
                    >
                      <span className="flex items-baseline justify-between text-sm">
                        <span className="font-medium">{c.category}</span>
                        <span className="text-muted-foreground tabular-nums">
                          {c.count} item{c.count === 1 ? "" : "s"} · {aud(c.value)}
                        </span>
                      </span>
                      <span className="h-2 w-full overflow-hidden rounded-full bg-muted">
                        <span
                          className="block h-full rounded-full bg-primary"
                          style={{ width: `${Math.max(3, (c.value / maxCategoryValue) * 100)}%` }}
                        />
                      </span>
                    </button>
                  ))
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Where it&apos;s listed</CardTitle>
                <CardDescription>Items with a live listing on each platform.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 pt-0">
                {dashboard.byPlatform.map((p) => (
                  <div key={p.platform} className="grid gap-1">
                    <span className="flex items-baseline justify-between text-sm">
                      <span className="font-medium">
                        {p.platform === "Marketplace" ? "Facebook Marketplace" : p.platform}
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        {p.count} listed
                      </span>
                    </span>
                    <span className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <span
                        className="block h-full rounded-full bg-primary"
                        style={{ width: `${Math.max(p.count > 0 ? 3 : 0, (p.count / maxPlatformCount) * 100)}%` }}
                      />
                    </span>
                  </div>
                ))}
                <p className="text-xs text-muted-foreground">
                  Listings are still created on each platform by hand — this just shows where stock already sits.
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Attention tables — tap a row to open the item. */}
          <Card>
            <CardHeader>
              <CardTitle>Stale listings</CardTitle>
              <CardDescription>
                Listed 30+ days with no sale. Consider a price drop, new photos, or relisting.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-0">
              {dashboard.staleItems.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing stale — no listed item is 30+ days old.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Item</TableHead>
                      <TableHead className="text-right">Listed</TableHead>
                      <TableHead className="text-right">Asking</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {dashboard.staleItems.map((item) => (
                      <TableRow
                        key={item.id}
                        className="cursor-pointer"
                        onClick={() => openItem(item.id)}
                      >
                        <TableCell className="max-w-0 truncate font-medium">{item.title}</TableCell>
                        <TableCell className="text-right tabular-nums">{daysListed(item)} days</TableCell>
                        <TableCell className="text-right tabular-nums">{aud(item.askingPrice)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
              {dashboard.staleCount > dashboard.staleItems.length && (
                <Button variant="link" className="mt-2 px-0" onClick={() => jumpToChip("stale")}>
                  See all {dashboard.staleCount} stale items <ArrowRight className="size-3.5" />
                </Button>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recently sold</CardTitle>
              <CardDescription>Latest sales, most recent first.</CardDescription>
            </CardHeader>
            <CardContent className="pt-0">
              {dashboard.recentSold.length === 0 ? (
                <p className="text-sm text-muted-foreground">No sales recorded yet.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Item</TableHead>
                      <TableHead className="text-right">Sold</TableHead>
                      <TableHead className="text-right">Price</TableHead>
                      <TableHead className="text-right">Profit</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {dashboard.recentSold.map((item) => (
                      <TableRow
                        key={item.id}
                        className="cursor-pointer"
                        onClick={() => openItem(item.id)}
                      >
                        <TableCell className="max-w-0 truncate font-medium">{item.title}</TableCell>
                        <TableCell className="text-right tabular-nums">{item.soldDate || "—"}</TableCell>
                        <TableCell className="text-right tabular-nums">{aud(item.soldPrice)}</TableCell>
                        <TableCell className="text-right tabular-nums">{aud(realisedProfit(item))}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {loaded && items.length === 0 && (
            <Card className="border-dashed">
              <CardContent className="grid justify-items-center gap-3 py-10 text-center">
                <h2 className="text-lg font-semibold">Your inventory is empty</h2>
                <p className="text-sm text-muted-foreground">
                  Add your first item, or load the two sample finds so you can see the layout.
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <Button onClick={openAdd}>
                    <Plus /> Add first item
                  </Button>
                  <Button variant="outline" onClick={loadSamples}>
                    Load 2 sample items
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          <div className="flex flex-wrap gap-2">
            <Button onClick={openAdd}>
              <Plus /> Add item
            </Button>
            <Button variant="outline" onClick={exportCsv} disabled={items.length === 0}>
              <Download /> Export CSV
            </Button>
            <Button variant="outline" onClick={() => jumpToChip("all")}>
              View all stock <ArrowRight className="size-4" />
            </Button>
          </div>
        </section>

      ) : tab === "social" ? (
        <section className="mt-6">
          <h2 className="text-xl font-semibold tracking-tight">Social — Instagram posts</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Plan and draft Instagram posts linked to your items. Pick a photo, edit the caption and hashtags,
            set a date — then copy the caption and post it from your phone. This app never posts to Instagram
            for you.
          </p>
          {socialMissing && (
            <Alert variant="destructive" className="mt-4">
              <TriangleAlert className="size-4" />
              <AlertTitle>Social posts table missing</AlertTitle>
              <AlertDescription>
                Re-run supabase/schema.sql in the Supabase SQL Editor, then reload this page.
              </AlertDescription>
            </Alert>
          )}
          <div className="mt-4">
            <Button onClick={() => setPostDraft(emptySocialPost())}>
              <Plus /> New post
            </Button>
          </div>

          {postDraft &&
            (() => {
              const linkedItem = postDraft.itemId
                ? items.find((i) => i.id === postDraft.itemId) || null
                : null;
              const photoChoices = linkedItem
                ? linkedItem.photos
                : Array.from(
                    new Set([...items.flatMap((i) => i.photos), ...library.map((l) => l.url)]),
                  );
              const fullCaption = `${postDraft.caption}${postDraft.hashtags ? `\n\n${postDraft.hashtags}` : ""}`;
              return (
                <Card className="mt-4">
                  <CardHeader>
                    <CardTitle>
                      {posts.some((p) => p.id === postDraft.id) ? "Edit post" : "New post"}
                    </CardTitle>
                    {postDraft.itemTitle && (
                      <CardDescription>Linked item: {postDraft.itemTitle}</CardDescription>
                    )}
                  </CardHeader>
                  <CardContent className="grid gap-4">
                    <div className="grid gap-2">
                      <Label>Photo</Label>
                      {photoChoices.length > 0 ? (
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
                          {photoChoices.map((u) => (
                            <button
                              key={u}
                              type="button"
                              className={cn(
                                "relative overflow-hidden rounded-lg border transition",
                                postDraft.photoUrl === u
                                  ? "ring-2 ring-primary ring-offset-2"
                                  : "hover:border-foreground/40",
                              )}
                              onClick={() => setPostDraft({ ...postDraft, photoUrl: u })}
                              title="Use this photo for the post"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={u} alt="Post photo option" loading="lazy" className="aspect-square w-full object-cover" />
                              {postDraft.photoUrl === u && (
                                <Badge className="absolute top-1 right-1">
                                  <Check className="size-3" /> Photo
                                </Badge>
                              )}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          No photos yet — add photos to the item, or upload some to the Photos tab first. You
                          can still draft the caption.
                        </p>
                      )}
                    </div>
                    {postDraft.photoUrl && (
                      <div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setPostDraft({ ...postDraft, photoUrl: "" })}
                        >
                          Remove photo
                        </Button>
                      </div>
                    )}
                    <div className="grid gap-2">
                      <Label>Caption</Label>
                      <Textarea
                        value={postDraft.caption}
                        onChange={(e) => setPostDraft({ ...postDraft, caption: e.target.value })}
                        placeholder="Write the caption…"
                        rows={8}
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label>Hashtags</Label>
                      <Input
                        value={postDraft.hashtags}
                        onChange={(e) => setPostDraft({ ...postDraft, hashtags: e.target.value })}
                        placeholder="#vintage #retro …"
                      />
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="grid gap-2">
                        <Label>Status</Label>
                        <Select
                          value={postDraft.status}
                          onValueChange={(v) => setPostDraft({ ...postDraft, status: v as PostStatus })}
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {POST_STATUSES.map((s) => (
                              <SelectItem key={s} value={s}>
                                {s}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="grid gap-2">
                        <Label>Scheduled date</Label>
                        <Input
                          type="date"
                          value={postDraft.scheduledDate}
                          onChange={(e) => setPostDraft({ ...postDraft, scheduledDate: e.target.value })}
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        onClick={async () => {
                          const ok = await savePost(postDraft);
                          if (ok) {
                            setPostDraft(null);
                            toast.success("Post saved");
                          }
                        }}
                      >
                        Save post
                      </Button>
                      <Button variant="outline" onClick={() => copyText(fullCaption)}>
                        <Copy /> Copy caption
                      </Button>
                      <Button variant="ghost" onClick={() => setPostDraft(null)}>
                        Cancel
                      </Button>
                      {posts.some((p) => p.id === postDraft.id) && (
                        <Button variant="destructive" onClick={() => deletePost(postDraft)}>
                          Delete
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })()}

          <p className="mt-6 text-sm text-muted-foreground">
            {sortedPosts.length} post{sortedPosts.length === 1 ? "" : "s"} · {sortedPosts.filter((p) => p.status === "Ready").length} ready ·{" "}
            {sortedPosts.filter((p) => p.status === "Posted").length} posted
          </p>
          {loaded && sortedPosts.length === 0 && !postDraft && (
            <Card className="mt-4 border-dashed">
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No posts planned yet. Open any item and tap “Create post”, or start a blank one above.
              </CardContent>
            </Card>
          )}
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {sortedPosts.map((p) => (
              <Card
                key={p.id}
                className="cursor-pointer overflow-hidden p-0 transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                role="button"
                tabIndex={0}
                aria-label={`Edit post: ${p.itemTitle || p.caption.split("\n")[0] || "Untitled post"}`}
                onClick={() => {
                  setPostDraft(p);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setPostDraft(p);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }
                }}
              >
                {p.photoUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={p.photoUrl}
                    alt={p.itemTitle || "Post photo"}
                    loading="lazy"
                    className="aspect-[4/3] w-full object-cover"
                  />
                )}
                <CardContent className="grid gap-2 px-4 pt-4 pb-4">
                  <div className="flex flex-wrap gap-2">
                    <Badge variant={p.status === "Posted" ? "default" : "secondary"}>{p.status}</Badge>
                    {p.scheduledDate && <Badge variant="outline">{p.scheduledDate}</Badge>}
                  </div>
                  <h3 className="font-semibold">
                    {p.itemTitle || p.caption.split("\n")[0] || "Untitled post"}
                  </h3>
                  {p.caption && (
                    <p className="line-clamp-2 text-sm text-muted-foreground">
                      {p.caption.split("\n").slice(0, 2).join(" ")}
                    </p>
                  )}
                  {p.hashtags && <p className="text-sm text-muted-foreground">{p.hashtags}</p>}
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      ) : tab === "photos" ? (
        <section className="mt-6">
          <h2 className="text-xl font-semibold tracking-tight">Photo library</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Bulk-upload your shoot photos here, then pick them when you add each item — no typing on shoot day.
            Photos are resized to a max of 1600px before upload so they stay light.
          </p>
          {libraryMissing && (
            <Alert variant="destructive" className="mt-4">
              <TriangleAlert className="size-4" />
              <AlertTitle>Photo library table missing</AlertTitle>
              <AlertDescription>
                Re-run supabase/schema.sql in the Supabase SQL Editor, then reload this page.
              </AlertDescription>
            </Alert>
          )}
          <div className="mt-4 grid gap-2">
            <Label htmlFor="library-upload">Upload photos</Label>
            <Input
              id="library-upload"
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => {
                handleLibraryFiles(e.target.files);
                e.target.value = "";
              }}
            />
            {uploadingLibrary && <p className="text-sm text-muted-foreground">Uploading photos…</p>}
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            {library.length} photo{library.length === 1 ? "" : "s"} in the library · {unusedLibraryCount} not
            yet used on an item
          </p>
          {loaded && library.length === 0 && !uploadingLibrary && (
            <Card className="mt-4 border-dashed">
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No photos in the library yet. Upload a batch above — for example, everything from tomorrow’s
                shoot.
              </CardContent>
            </Card>
          )}
          <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-8">
            {library.map((p) => {
              const used = usedPhotoUrls.has(p.url);
              return (
                <span key={p.id} className="relative overflow-hidden rounded-lg border">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt="Library photo" loading="lazy" className="aspect-square w-full object-cover" />
                  {used && (
                    <Badge variant="secondary" className="absolute top-1 right-1">
                      Used
                    </Badge>
                  )}
                  <Button
                    variant="destructive"
                    size="icon-sm"
                    className="absolute right-1 bottom-1"
                    onClick={() => deleteLibraryPhoto(p)}
                    title="Remove from library"
                    aria-label="Remove photo from library"
                  >
                    <X />
                  </Button>
                </span>
              );
            })}
          </div>
        </section>
      ) : tab === "shoot" ? (
        <ShootFlow
          items={items}
          library={library}
          onLibraryChange={addLibraryPhotos}
          saveItem={saveItem}
          patchItem={patchItem}
          onSendEbayDraft={sendEbayDraft}
          onPublishEbay={publishEbay}
        />
      ) : (
        <section className="mt-6">
          <div className="relative">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search your stock…"
              aria-label="Search stock"
              className="pl-9"
            />
          </div>
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {CHIPS.map((c) => (
              <Button
                key={c.id}
                variant={chip === c.id ? "default" : "outline"}
                size="sm"
                className="shrink-0 rounded-full"
                onClick={() => setChip(c.id)}
              >
                {c.label}
                {c.id === "needs-photo" && dashboard.needsPhoto > 0 ? ` (${dashboard.needsPhoto})` : ""}
                {c.id === "to-list" && dashboard.toList > 0 ? ` (${dashboard.toList})` : ""}
                {c.id === "stale" && dashboard.staleCount > 0 ? ` (${dashboard.staleCount})` : ""}
                {c.id === "listed" && listedItemsCount > 0 ? ` (${listedItemsCount})` : ""}
                {c.id === "sold" && dashboard.soldCount > 0 ? ` (${dashboard.soldCount})` : ""}
              </Button>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Label htmlFor="cat-filter" className="text-muted-foreground">
              Category
            </Label>
            <Select value={catFilter} onValueChange={(v) => v && setCatFilter(v)}>
              <SelectTrigger id="cat-filter" className="w-[160px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All</SelectItem>
                {CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Label htmlFor="sort-select" className="text-muted-foreground">
              Sort
            </Label>
            <Select value={sort} onValueChange={(v) => v && setSort(v)}>
              <SelectTrigger id="sort-select" className="w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="newest">Newest first</SelectItem>
                <SelectItem value="oldest-listed">Oldest listed first</SelectItem>
                <SelectItem value="highest-profit">Highest profit first</SelectItem>
              </SelectContent>
            </Select>
            <span className="ml-auto">
              {visible.length} item{visible.length === 1 ? "" : "s"}
            </span>
          </div>

          {!loaded && (
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <Card key={i} className="overflow-hidden p-0">
                  <Skeleton className="aspect-[4/3] w-full rounded-none" />
                  <CardContent className="grid gap-2 px-4 pt-4 pb-4">
                    <Skeleton className="h-4 w-2/3" />
                    <Skeleton className="h-4 w-1/2" />
                    <Skeleton className="h-4 w-full" />
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {loaded && items.length === 0 && !showForm && (
            <Card className="mt-6 border-dashed">
              <CardContent className="grid justify-items-center gap-3 py-10 text-center">
                <h2 className="text-lg font-semibold">Your inventory is empty</h2>
                <p className="text-sm text-muted-foreground">
                  Add your first item, or load the two sample finds so you can see the layout.
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <Button onClick={openAdd}>
                    <Plus /> Add first item
                  </Button>
                  <Button variant="outline" onClick={loadSamples}>
                    Load 2 sample items
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Samples: Ice-Busters sno-cone maker ($20) and 5 vintage Coca-Cola Yo Yos ($25). Clearly
                  marked as samples, and deletable.
                </p>
              </CardContent>
            </Card>
          )}

          {loaded && visible.length === 0 && items.length > 0 && (
            <Card className="mt-6 border-dashed">
              <CardContent className="grid justify-items-center gap-3 py-10 text-center text-sm text-muted-foreground">
                <p>No items match those filters. Try clearing the search or filters.</p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSearch("");
                    setChip("all");
                    setCatFilter("All");
                  }}
                >
                  Clear search &amp; filters
                </Button>
              </CardContent>
            </Card>
          )}

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
            {visible.map((item) => {
              const stale = isStale(item);
              const listedDays = daysListed(item);
              return (
                <Card
                  key={item.id}
                  className="cursor-pointer overflow-hidden p-0 transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  role="button"
                  tabIndex={0}
                  aria-label={`Open ${item.title}`}
                  onClick={() => {
                    setSelectedId(item.id);
                    setActivePlatform("eBay");
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedId(item.id);
                      setActivePlatform("eBay");
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }
                  }}
                >
                  {item.photos.length > 0 && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.photos[0]}
                      alt={item.title}
                      loading="lazy"
                      className="aspect-[4/3] w-full object-cover"
                    />
                  )}
                  <CardContent className="grid gap-2 px-4 pt-4 pb-4">
                    <div className="flex flex-wrap gap-2">
                      <Badge variant={item.status === "Sold" ? "default" : "secondary"}>
                        {stageLabel(item)}
                      </Badge>
                      {item.isSample && <Badge variant="outline">Sample</Badge>}
                      {stale && (
                        <Badge className="bg-amber-100 text-amber-900 hover:bg-amber-100 dark:bg-amber-950 dark:text-amber-200 dark:hover:bg-amber-950">
                          Stale — listed {listedDays} days
                        </Badge>
                      )}
                    </div>
                    <h3 className="font-semibold">{item.title}</h3>
                    <p className="text-sm font-medium">
                      Paid {aud(item.cost)} · Asking {aud(item.askingPrice)}
                    </p>
                    {item.description && (
                      <p className="line-clamp-2 text-sm text-muted-foreground">{item.description}</p>
                    )}
                    <p className="text-sm text-muted-foreground">
                      {[item.eraBrand, item.condition, item.category].filter(Boolean).join(" · ")}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      <footer className="mt-10 pb-24 text-[13px] leading-relaxed text-muted-foreground lg:pb-8">
        <p>
          Nice Find inventory · Goal: sell $50,000 of stock (target pace {aud(WEEKLY_PACE)} a week). This
          app does <strong className="text-foreground">not</strong> auto-post to Facebook Marketplace,
          Depop or Instagram — copy the generated description or caption into each platform and tick the
          status off here. eBay drafts are only created when you tap “Send to eBay (draft)”, and nothing
          goes live on eBay until you tap “Publish on eBay”.{" "}
          <a href="/api/logout" className="font-medium text-primary underline-offset-4 hover:underline">
            Lock app
          </a>
        </p>
      </footer>

      <AlertDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirm?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const action = confirm?.action;
                setConfirm(null);
                action?.();
              }}
            >
              {confirm?.actionLabel ?? "Confirm"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
        </main>
        <MobileNav
          tab={tab as SidebarTab}
          onNavigate={(next) => handleTabChange(next)}
          photoCount={unusedLibraryCount}
          readyPosts={readyPostsCount}
        />
      </SidebarInset>
    </SidebarProvider>
  );
}
