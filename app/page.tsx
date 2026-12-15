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
  Flag,
  Info,
  Pencil,
  Plus,
  Search,
  Star,
  Tag,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { AppSidebar, type QueueChip, type SidebarTab } from "@/components/app-sidebar";
import { MobileNav } from "@/components/mobile-nav";
import { SiteHeader } from "@/components/site-header";
import { ShootFlow } from "@/components/shoot/shoot-flow";
import { PhotoDropzone } from "@/components/photo-dropzone";
import {
  loadBatches,
  loadBatchesFromSupabase,
  loadShootItems,
  loadShootItemsFromSupabase,
  type ShootBatch,
  type ShootItem,
} from "@/lib/shoot";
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
  isStale,
  newItemId,
  newLibraryId,
  normaliseCategory,
  potentialProfit,
  realisedProfit,
  type Category,
  type Item,
  type ItemStatus,
  type LibraryPhoto,
  type PlatformInfo,
  type PlatformName,
  type PlatformStatus,
} from "../lib/types";
import { deletePhotoFromSupabase, getSupabase, isSupabaseConfigured, uploadPhotoToSupabase } from "../lib/supabase";
import { resizeImageFile } from "../lib/images";
import { platformDescription } from "../lib/platformCopy";

const LOCAL_KEY = "nice-find-items-v1";
const LOCAL_LIBRARY_KEY = "nice-find-library-v1";
const GOAL = 50000;
const WEEKLY_PACE = 962;

/**
 * Money field that behaves while typing: zero shows as an empty field
 * with a 0 placeholder (no stuck leading 0 to delete), and partial
 * entries like "0." or "12.5" survive keystrokes. The parent still
 * receives a number on every change.
 */
function MoneyInput(props: {
  id: string;
  value: number;
  onChange: (value: number) => void;
}) {
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? (props.value === 0 ? "" : String(props.value));
  return (
    <Input
      id={props.id}
      type="number"
      inputMode="decimal"
      min="0"
      step="0.01"
      placeholder="0"
      value={shown}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        setText(e.target.value);
        const n = Number(e.target.value);
        props.onChange(Number.isFinite(n) ? n : 0);
      }}
      onBlur={() => setText(null)}
    />
  );
}

/** Listing link rule (Mitch, 12 Dec 2026): eBay/Depop items cannot be
 *  marked Listed without a listing URL — the link is what puts them
 *  in the public shop. Marketplace is exempt (never in the shop).
 *  Items already Listed without a link keep their status. */
function isListingUrl(value: string): boolean {
  const v = value.trim();
  return v.length > 3 && !/\s/.test(v) && v.includes(".");
}

function listedNeedsUrl(platform: PlatformName, status: PlatformStatus, url: string): boolean {
  return (platform === "eBay" || platform === "Depop") && status !== "Listed" && !isListingUrl(url);
}

function sampleItems(): Item[] {
  const now = new Date().toISOString();
  return [
    {
      ...emptyItem(),
      id: newItemId(),
      title: "Vintage ICE-BUSTERS Sno-Cone Maker (1985 Lanard Toys)",
      description:
        "Vintage ICE-BUSTERS sno-cone machine maker, 1985 Lanard Toys. Rare 80s Ghostbusters-craze knockoff.",
      category: "Toys & Figures",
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
      category: "Toys & Figures",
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
    category: normaliseCategory(row.category),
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
  const [tab, setTab] = useState<"stock" | "photos" | "dashboard" | "shoot">("dashboard");
  const [library, setLibrary] = useState<LibraryPhoto[]>([]);
  const [libraryMissing, setLibraryMissing] = useState(false);
  const [libraryFilter, setLibraryFilter] = useState<"all" | "unused" | "used">("all");
  const [librarySelect, setLibrarySelect] = useState<Set<string> | null>(null);
  const [uploadingLibrary, setUploadingLibrary] = useState(false);
  const [showLibraryPicker, setShowLibraryPicker] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Read-only shoot snapshot so Home can show pipeline state. ShootFlow
  // owns the real state; this refreshes whenever Home is shown.
  const [homeBatches, setHomeBatches] = useState<ShootBatch[]>([]);
  const [homeShootItems, setHomeShootItems] = useState<ShootItem[]>([]);
  const [findRequests, setFindRequests] = useState<
    { id: string; created_at: string; name: string; email: string; phone: string; looking_for: string; category: string; condition: string; max_price: number | null; details: string; status: string }[]
  >([]);
  const [activePlatform, setActivePlatform] = useState<PlatformName>("eBay");
  const [heroIndex, setHeroIndex] = useState(0);
  useEffect(() => {
    setHeroIndex(0);
  }, [selectedId]);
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
      } else {
        try {
          const raw = localStorage.getItem(LOCAL_KEY);
          if (raw) setItems(JSON.parse(raw) as Item[]);
          const rawLib = localStorage.getItem(LOCAL_LIBRARY_KEY);
          if (rawLib) setLibrary(JSON.parse(rawLib) as LibraryPhoto[]);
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



  useEffect(() => {
    if (tab !== "dashboard") return;
    let cancelled = false;
    (async () => {
      const [batches, shootItems] = await Promise.all([
        loadBatchesFromSupabase(),
        loadShootItemsFromSupabase(),
      ]);
      if (cancelled) return;
      setHomeBatches(batches ?? loadBatches());
      setHomeShootItems(shootItems ?? loadShootItems());
      const supabase = getSupabase();
      if (supabase) {
        const { data } = await supabase
          .from("find_requests")
          .select("*")
          .order("created_at", { ascending: false });
        if (!cancelled && data) setFindRequests(data as typeof findRequests);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tab]);

  // URLs already attached to an item, so the library can mark them "Used".
  const usedPhotoUrls = useMemo(
    () => new Set(items.flatMap((i) => i.photos)),
    [items],
  );
  const unusedLibraryCount = library.filter((p) => !usedPhotoUrls.has(p.url)).length;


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
    const unpriced = items.filter((i) => i.status !== "Sold" && i.askingPrice <= 0).length;
    const ebayDrafts = items.filter((i) => i.ebayDraftStatus === "draft").length;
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
    // Category performance: the buying brief.
    const catPerf = CATEGORIES.map((c) => {
      const catSold = sold.filter((i) => i.category === c);
      const catStock = items.filter((i) => i.category === c && i.status !== "Sold");
      const soldAmt = catSold.reduce((sum, i) => sum + (i.soldPrice || 0), 0);
      const profitAmt = catSold.reduce((sum, i) => sum + realisedProfit(i), 0);
      const days = catSold
        .map((i) => {
          const listed = PLATFORM_NAMES.map((pl) => i.platforms[pl]?.listedDate).filter(Boolean).sort()[0];
          if (!listed || !i.soldDate) return null;
          return Math.max(0, Math.round((new Date(i.soldDate).getTime() - new Date(listed).getTime()) / 86400000));
        })
        .filter((d): d is number => d !== null);
      return {
        category: c, soldCount: catSold.length, soldAmt, profitAmt,
        margin: soldAmt > 0 ? (profitAmt / soldAmt) * 100 : null,
        avgDays: days.length ? Math.round(days.reduce((a, b) => a + b, 0) / days.length) : null,
        stockCount: catStock.length,
        stockValue: catStock.reduce((sum, i) => sum + (i.askingPrice || 0), 0),
      };
    }).filter((c) => c.soldCount > 0 || c.stockCount > 0)
      .sort((a, b) => b.profitAmt - a.profitAmt);
    // Platform profit split (sold there).
    const platformPerf = PLATFORM_NAMES.map((pl) => {
      const there = sold.filter((i) => i.platforms[pl]?.status === "Sold");
      return {
        platform: pl, count: there.length,
        soldAmt: there.reduce((sum, i) => sum + (i.soldPrice || 0), 0),
        profitAmt: there.reduce((sum, i) => sum + realisedProfit(i), 0),
        listedCount: items.filter((i) => i.platforms[pl]?.status === "Listed").length,
      };
    });
    // Ageing of listed stock, in dollars.
    const ageing = [
      { label: "0–14 days", min: 0, max: 14 },
      { label: "15–30 days", min: 15, max: 30 },
      { label: "31–60 days", min: 31, max: 60 },
      { label: "60+ days", min: 61, max: Infinity },
    ].map((b) => {
      const inBucket = items.filter((i) => {
        const d = daysListed(i);
        return i.status === "Listed" && d !== null && d >= b.min && d <= b.max;
      });
      return { ...b, count: inBucket.length, value: inBucket.reduce((sum, i) => sum + (i.askingPrice || 0), 0) };
    });
    // Price realisation: sold vs asking.
    const realised = sold.filter((i) => i.askingPrice > 0 && i.soldPrice > 0);
    const realisation = realised.length
      ? (realised.reduce((sum, i) => sum + i.soldPrice, 0) / realised.reduce((sum, i) => sum + i.askingPrice, 0)) * 100
      : null;
    const weeksToGo = totalSold >= GOAL ? 0 : Math.ceil((GOAL - totalSold) / WEEKLY_PACE);
    const pacePct = Math.min(100, (soldThisWeek / WEEKLY_PACE) * 100);
    const marginPct = totalSold > 0 ? (profit / totalSold) * 100 : 0;
    return {
      totalStockCost, totalListedValue, totalSold, soldThisWeek, profit, staleCount,
      soldCount: sold.length, needsPhoto, toList, listedCount, watchingCount,
      monthlySold, byCategory, byPlatform, staleItems, needsPhotoItems, recentSold,
      weeksToGo, pacePct, marginPct, unpriced, ebayDrafts, catPerf, platformPerf, ageing, realisation,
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
    try {
      const res = await fetch("/api/ebay/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId: item.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not send the draft to eBay.");
        return;
      }
      patchItem(item.id, { ebayOfferId: data.offerId, ebayDraftStatus: "draft" });
      toast.success("Draft sent to eBay — not live yet");
    } catch {
      toast.error("Could not reach the app — check your connection and try again.");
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
    try {
      const res = await fetch("/api/ebay/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId: item.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not publish the draft on eBay.");
        return;
      }
      patchItem(item.id, {
        ebayDraftStatus: "published",
        platforms: {
          ...item.platforms,
          eBay: { status: "Listed", listedDate: todayLocal(), url: data.listingUrl },
        },
      });
      if (data.warning) toast.error(data.warning);
      toast.success("Published on eBay");
    } catch {
      toast.error("Could not reach the app — check your connection and try again.");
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

  function deleteSelectedLibraryPhotos() {
    if (!librarySelect || librarySelect.size === 0) return;
    const selected = library.filter((p) => librarySelect.has(p.id));
    const usedCount = selected.filter((p) => usedPhotoUrls.has(p.url)).length;
    setConfirm({
      title: `Remove ${selected.length} photos from the library?`,
      description:
        usedCount > 0
          ? `${usedCount} of them are used on items — those items keep their copies. The rest cannot be undone.`
          : "This cannot be undone.",
      actionLabel: `Remove ${selected.length}`,
      action: () => {
        void (async () => {
          for (const photo of selected) {
            await doDeleteLibraryPhoto(photo, usedPhotoUrls.has(photo.url));
          }
          setLibrarySelect(null);
        })();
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

  // Hash routing: refresh keeps your place, tabs are linkable.
  useEffect(() => {
    const h = window.location.hash.replace("#", "");
    if (["dashboard", "shoot", "stock", "photos"].includes(h)) setTab(h as typeof tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleTabChange(v: string | null) {
    if (!v) return;
    window.scrollTo({ top: 0 });
    window.history.replaceState(null, "", `#${v}`);
    if (v === "stock") {
      setTab("stock");
      setSelectedId(null);
    } else if (v === "photos") {
      setTab("photos");
      setSelectedId(null);
    } else if (v === "shoot") {
      setTab("shoot");
      setSelectedId(null);
    } else if (v === "dashboard") {
      setTab("dashboard");
      setSelectedId(null);
    }
  }

  const reviewCount = homeShootItems.filter(
    (i) => !i.approved && (i.workStatus === "waiting-review" || i.workStatus === "needs-call"),
  ).length;
  const publishCount = homeShootItems.filter((i) => i.approved && i.workStatus !== "done").length;
  const activeBatches = homeBatches.filter((b) => b.status !== "done").length;
  const openFindRequestsCount = findRequests.filter((r) => r.status === "open" || r.status === "awaiting-payment").length;
  const needsYou = [
    openFindRequestsCount > 0 && {
      id: "find-requests",
      label: "Find Requests",
      hint: "People hunting — check against your stock and sourcing",
      count: openFindRequestsCount,
      icon: Search,
      alert: true,
      onClick: () => document.getElementById("find-requests")?.scrollIntoView({ behavior: "smooth" }),
    },
    reviewCount > 0 && {
      id: "review",
      label: "Ready for your review",
      hint: "Identified and priced — approve or correct",
      count: reviewCount,
      icon: Flag,
      alert: true,
      onClick: () => handleTabChange("shoot"),
    },
    publishCount > 0 && {
      id: "publish",
      label: "Ready to publish",
      hint: "Approved — post them, then mark listed",
      count: publishCount,
      icon: Tag,
      alert: true,
      onClick: () => handleTabChange("shoot"),
    },
    dashboard.ebayDrafts > 0 && {
      id: "drafts",
      label: "eBay drafts waiting to publish",
      hint: "Draft created — nothing live until you publish",
      count: dashboard.ebayDrafts,
      icon: Tag,
      alert: false,
      onClick: () => jumpToChip("to-list"),
    },
    dashboard.toList > 0 && {
      id: "to-list",
      label: "Ready to list",
      hint: "Priced and photographed, not listed yet",
      count: dashboard.toList,
      icon: Tag,
      alert: false,
      onClick: () => jumpToChip("to-list"),
    },
    dashboard.staleCount > 0 && {
      id: "stale",
      label: "Stale listings",
      hint: "Listed 30+ days — price drop, new photos, or relist",
      count: dashboard.staleCount,
      icon: Clock,
      alert: true,
      onClick: () => jumpToChip("stale"),
    },
    dashboard.needsPhoto > 0 && {
      id: "needs-photo",
      label: "Needs photo",
      hint: "In stock with no shoot yet",
      count: dashboard.needsPhoto,
      icon: Camera,
      alert: false,
      onClick: () => jumpToChip("needs-photo"),
    },
    dashboard.unpriced > 0 && {
      id: "unpriced",
      label: "No asking price",
      hint: "Can't list until priced",
      count: dashboard.unpriced,
      icon: TriangleAlert,
      alert: false,
      onClick: () => jumpToChip("all"),
    },
  ].filter(Boolean) as {
    id: string;
    label: string;
    hint: string;
    count: number;
    icon: typeof Flag;
    alert: boolean;
    onClick: () => void;
  }[];
  const openFindRequests = findRequests.filter((r) => r.status === "open" || r.status === "awaiting-payment");
  async function setFindRequestStatus(id: string, status: string) {
    setFindRequests((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
    const supabase = getSupabase();
    if (supabase) await supabase.from("find_requests").update({ status }).eq("id", id);
  }
  const pipeline = [
    {
      label: "Shooting",
      count: activeBatches,
      hint: activeBatches === 1 ? "active batch" : "active batches",
      onClick: () => handleTabChange("shoot"),
    },
    {
      label: "To list",
      count: dashboard.toList,
      hint: "ready to post",
      onClick: () => jumpToChip("to-list"),
    },
    {
      label: "Listed",
      count: dashboard.listedCount,
      hint: aud(dashboard.totalListedValue),
      onClick: () => jumpToChip("listed"),
    },
    {
      label: "Sold",
      count: dashboard.soldCount,
      hint: aud(dashboard.totalSold),
      onClick: () => jumpToChip("sold"),
    },
  ];

  const progressPct = Math.min(100, (dashboard.totalSold / GOAL) * 100);
  const maxMonthly = Math.max(...dashboard.monthlySold.map((m) => m.total), 1);
  const selected = selectedId ? items.find((i) => i.id === selectedId) || null : null;

  const viewTitle = selected
    ? "Stock"
    : tab === "dashboard"
      ? "Home"
      : tab === "stock"
        ? "Stock"
        : tab === "photos"
          ? "Photo library"
          : "Shoot";

  return (
    <SidebarProvider
      style={
        {
          "--sidebar-width": "calc(var(--spacing) * 72)",
          "--header-height": "calc(var(--spacing) * 14)",
        } as CSSProperties
      }
    >
      <AppSidebar
        tab={tab as SidebarTab}
        onNavigate={(next) => handleTabChange(next)}
        onQueue={(chip: QueueChip) => jumpToChip(chip)}
        photoCount={unusedLibraryCount}
        needsPhoto={dashboard.needsPhoto}
        toList={dashboard.toList}
        staleCount={dashboard.staleCount}
        totalSold={dashboard.totalSold}
        goalPct={progressPct}
      />
      <SidebarInset>
        <SiteHeader title={viewTitle} onAdd={openAdd} onShoot={() => handleTabChange("shoot")} />
        <main className="flex min-w-0 flex-1 flex-col overflow-x-clip px-5 lg:px-8">


      {/* Navigation now lives in the sidebar (desktop) and the bottom nav (phone). */}

      {!isSupabaseConfigured && (
        <Alert className="mt-6">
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
              <Label>Photos</Label>
              <PhotoDropzone
                id="item-photos"
                label="Tap to add photos, or drop them here"
                uploading={uploading}
                compact
                onFiles={(files) => void handlePhotoFiles(files)}
              />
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
                        inDraft ? "ring-2 ring-brand ring-offset-2" : "hover:border-foreground/40",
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
                <MoneyInput id="item-cost" value={draft.cost}
                  onChange={(cost) => setDraft({ ...draft, cost })} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="item-price">Asking price (AUD)</Label>
                <MoneyInput id="item-price" value={draft.askingPrice}
                  onChange={(askingPrice) => setDraft({ ...draft, askingPrice })} />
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
                                    <SelectItem
                                      key={s}
                                      value={s}
                                      disabled={
                                        s === "Listed" &&
                                        listedNeedsUrl(p, draft.platforms[p].status, draft.platforms[p].url)
                                      }
                                    >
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
                            {listedNeedsUrl(p, draft.platforms[p].status, draft.platforms[p].url) && (
                              <p className="text-xs text-muted-foreground">
                                Paste the listing link to mark it Listed — it’s what puts the item in the public shop.
                              </p>
                            )}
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
                      <MoneyInput id="item-sold-price" value={draft.soldPrice}
                        onChange={(soldPrice) => setDraft({ ...draft, soldPrice })} />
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
                      <MoneyInput id="item-postage" value={draft.postage}
                        onChange={(postage) => setDraft({ ...draft, postage })} />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="item-fees">Fees (AUD)</Label>
                      <MoneyInput id="item-fees" value={draft.fees}
                        onChange={(fees) => setDraft({ ...draft, fees })} />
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
        <section className="mt-6">
          <Button variant="ghost" size="sm" onClick={() => setSelectedId(null)} className="-ml-2">
            <ArrowLeft /> Back to stock
          </Button>

          {/* Title + price — the two things that matter, first. */}
          <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 max-w-3xl">
              <h2 className="text-2xl font-semibold tracking-tight text-balance">{selected.title}</h2>
              <p className="mt-1.5 text-sm text-muted-foreground">
                {[selected.eraBrand, selected.condition, selected.category].filter(Boolean).join(" · ")}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Badge variant={selected.status === "Sold" ? "default" : "secondary"}>
                {stageLabel(selected)}
              </Badge>
              {selected.isSample && <Badge variant="outline">Sample</Badge>}
              {isStale(selected) && (
                <Badge className="bg-amber-100 text-amber-900 hover:bg-amber-100 dark:bg-amber-950 dark:text-amber-200 dark:hover:bg-amber-950">
                  Stale — listed {daysListed(selected)} days
                </Badge>
              )}
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <span className="text-3xl font-semibold tabular-nums">
              {selected.status === "Sold" ? aud(selected.soldPrice) : aud(selected.askingPrice)}
            </span>
            <span className="text-sm text-muted-foreground tabular-nums">
              {selected.status === "Sold"
                ? `sold${selected.soldDate ? ` ${selected.soldDate}` : ""} · paid ${aud(selected.cost)} · profit ${aud(realisedProfit(selected))}`
                : `asking · paid ${aud(selected.cost)} · ${aud(selected.askingPrice - selected.cost)} potential profit`}
            </span>
          </div>

          <div className="mt-6 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_400px]">
            {/* Gallery + details */}
            <div className="grid min-w-0 gap-6">
              <div className="min-w-0">
                <div className="flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-2xl bg-white ring-1 ring-foreground/10">
                  {selected.photos.length > 0 ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={selected.photos[Math.min(heroIndex, selected.photos.length - 1)]}
                      alt={selected.title}
                      className="h-full w-full object-contain p-4"
                    />
                  ) : (
                    <div className="grid justify-items-center gap-2 text-neutral-400">
                      <Camera className="size-10" />
                      <p className="text-sm">No photos yet</p>
                    </div>
                  )}
                </div>
                {selected.photos.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {selected.photos.map((photo, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setHeroIndex(i)}
                        aria-label={`Show photo ${i + 1}`}
                        aria-current={i === heroIndex || undefined}
                        className={cn(
                          "flex size-16 items-center justify-center overflow-hidden rounded-lg bg-white ring-1 transition",
                          i === heroIndex ? "ring-2 ring-brand" : "ring-foreground/10 hover:ring-foreground/30",
                        )}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={photo} alt="" loading="lazy" className="h-full w-full object-contain p-1" />
                      </button>
                    ))}
                    <span className="ml-1 text-xs text-muted-foreground tabular-nums">
                      {selected.photos.length} photo{selected.photos.length === 1 ? "" : "s"} · hero first
                    </span>
                    <a
                      href={selected.photos[Math.min(heroIndex, selected.photos.length - 1)]}
                      target="_blank"
                      rel="noreferrer"
                      className="ml-auto inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline"
                    >
                      Open full size <ExternalLink className="size-3.5" />
                    </a>
                  </div>
                )}
              </div>

              {(selected.description || selected.completeness || selected.priceNotes) && (
                <div className="grid gap-3 text-sm">
                  {selected.description && (
                    <p className="leading-relaxed whitespace-pre-wrap">{selected.description}</p>
                  )}
                  {selected.completeness && (
                    <p className="text-muted-foreground">
                      <span className="font-medium text-foreground">Completeness:</span> {selected.completeness}
                    </p>
                  )}
                  {selected.priceNotes && (
                    <p className="text-muted-foreground">
                      <span className="font-medium text-foreground">Notes:</span> {selected.priceNotes}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Sell panel — copy-paste checklist per platform. */}
            {selected.status === "Sold" ? (
              <Card className="gap-3 bg-muted/50">
                <CardHeader className="pb-0">
                  <CardTitle>Sold</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-1.5 pt-0 text-sm">
                  <p>
                    <strong>{aud(selected.soldPrice)}</strong>
                    {selected.soldDate ? ` · ${selected.soldDate}` : ""}
                    {(() => {
                      const soldOn = PLATFORM_NAMES.filter((p) => selected.platforms[p].status === "Sold");
                      return soldOn.length > 0 ? ` · via ${soldOn.join(", ")}` : "";
                    })()}
                  </p>
                  <p className="text-muted-foreground tabular-nums">
                    Paid {aud(selected.cost)} · Profit {aud(realisedProfit(selected))}
                    {selected.postage > 0 || selected.fees > 0
                      ? ` · postage ${aud(selected.postage)} · fees ${aud(selected.fees)}`
                      : " · no postage or fees"}
                  </p>
                </CardContent>
              </Card>
            ) : (
              <Card className="min-w-0 gap-4 lg:sticky lg:top-20">
                <CardHeader className="pb-0">
                  <CardTitle>Sell it</CardTitle>
                </CardHeader>
                <CardContent className="grid min-w-0 gap-4 pt-0">
                  <Tabs value={activePlatform} onValueChange={(v) => setActivePlatform(v as PlatformName)}>
                    <TabsList variant="line" className="w-full">
                      {PLATFORM_NAMES.map((p) => (
                        <TabsTrigger key={p} value={p} className="min-w-0 flex-1">
                          {p === "Marketplace" ? "Marketplace" : p}
                          <span
                            className={cn(
                              "size-2 rounded-full",
                              selected.platforms[p].status === "Listed"
                                ? "bg-emerald-500"
                                : selected.platforms[p].status === "Sold"
                                  ? "bg-brand"
                                  : "bg-muted-foreground/30",
                            )}
                            title={selected.platforms[p].status}
                          />
                        </TabsTrigger>
                      ))}
                    </TabsList>
                  </Tabs>

                  {(() => {
                    const p = activePlatform;
                    const info = selected.platforms[p];
                    const text = platformDescription(p, selected);
                    const photoLimit = p === "eBay" ? 24 : p === "Marketplace" ? 10 : 4;
                    return (
                      <div className="grid min-w-0 gap-4">
                        {/* Copy rows — the listing job, top to bottom. */}
                        <div className="grid min-w-0 gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <p className="min-w-0 flex-1 truncate text-sm" title={selected.title}>
                              {selected.title}
                            </p>
                            <Button variant="outline" size="sm" onClick={() => copyText(selected.title)}>
                              <Copy /> Title
                            </Button>
                          </div>
                          <div className="flex items-center gap-2">
                            <p className="min-w-0 flex-1 text-sm tabular-nums">{aud(selected.askingPrice)}</p>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => copyText(String(selected.askingPrice))}
                            >
                              <Copy /> Price
                            </Button>
                          </div>
                          <pre className="max-h-44 max-w-full min-w-0 overflow-auto rounded-lg border bg-muted p-3 font-sans text-[13px] whitespace-pre-wrap break-words">
                            {text}
                          </pre>
                          <Button onClick={() => copyText(text)}>
                            <Copy /> Copy {p === "Marketplace" ? "Marketplace" : p} description
                          </Button>
                          <p className="text-xs text-muted-foreground">
                            Photos: {Math.min(selected.photos.length, photoLimit)} of {selected.photos.length}{" "}
                            used · {p} takes {p === "Depop" ? "4 in the app (8 on web), hero first" : `up to ${photoLimit}`}
                          </p>
                        </div>

                        {/* Bookkeeping — after listing. */}
                        <div className="grid min-w-0 gap-3 border-t pt-4">
                          <div className="grid min-w-0 grid-cols-2 gap-3">
                            <div className="grid gap-1.5">
                              <Label>Status</Label>
                              <Select
                                value={info.status}
                                onValueChange={(v) =>
                                  updatePlatform(selected, p, {
                                    status: v as PlatformStatus,
                                    listedDate:
                                      v === "Listed" && !info.listedDate
                                        ? new Date().toISOString().slice(0, 10)
                                        : info.listedDate,
                                  })
                                }
                              >
                                <SelectTrigger className="w-full">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {PLATFORM_STATUSES.map((s) => (
                                    <SelectItem
                                      key={s}
                                      value={s}
                                      disabled={s === "Listed" && listedNeedsUrl(p, info.status, info.url)}
                                    >
                                      {s}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            <div className="grid gap-1.5">
                              <Label>Listed date</Label>
                              <Input
                                type="date"
                                value={info.listedDate}
                                onChange={(e) => updatePlatform(selected, p, { listedDate: e.target.value })}
                              />
                            </div>
                          </div>
                          <div className="grid gap-1.5">
                            <Label>Listing URL</Label>
                            <Input
                              value={info.url}
                              onChange={(e) => updatePlatform(selected, p, { url: e.target.value })}
                              placeholder="Paste the live listing link"
                            />
                            {info.status === "Listed" && info.url && (p === "eBay" || p === "Depop") && (
                              <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                                <Check className="size-3.5" /> Shows in the public shop
                              </p>
                            )}
                            {listedNeedsUrl(p, info.status, info.url) && (
                              <p className="text-xs text-muted-foreground">
                                Paste the listing link to mark it Listed — it’s what puts the item in the public shop.
                              </p>
                            )}
                            {info.status === "Listed" && !info.url && (p === "eBay" || p === "Depop") && (
                              <p className="text-xs text-muted-foreground">
                                Paste the listing link and it appears in the public shop.
                              </p>
                            )}
                            {info.url && (
                              <a
                                href={info.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex w-fit items-center gap-1 text-sm font-medium text-brand hover:underline"
                              >
                                Open listing <ExternalLink className="size-3.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </CardContent>
              </Card>
            )}
          </div>

          <div className="sticky bottom-16 mt-8 flex flex-wrap items-center gap-2 border-t bg-background/95 py-3 backdrop-blur lg:bottom-0">
            {selected.status !== "Sold" && (
              <Button onClick={() => markAsSold(selected)}>Mark as sold</Button>
            )}
            <Button variant="outline" onClick={() => openEdit(selected)}>
              <Pencil /> Edit
            </Button>
            <Button
              variant="ghost"
              className="ml-auto text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={() => handleDelete(selected.id, selected.title)}
            >
              <Trash2 /> Delete
            </Button>
          </div>
        </section>
      ) : tab === "dashboard" ? (
        <section className="mt-6 grid gap-6">
          {/* Needs you — exceptions first. Only rows with something to do. */}
          <Card className="gap-3">
            <CardHeader className="pb-0">
              <CardTitle>Needs you</CardTitle>
              <CardDescription>
                {needsYou.length === 0
                  ? "Nothing waiting on you."
                  : `${needsYou.length} queue${needsYou.length === 1 ? "" : "s"} with work in them.`}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2 pt-0">
              {needsYou.length === 0 ? (
                <div>
                  <Button onClick={() => handleTabChange("shoot")}>
                    <Camera /> New shoot
                  </Button>
                </div>
              ) : (
                needsYou.map((row) => (
                  <Button
                    key={row.id}
                    variant="outline"
                    className={`h-auto w-full min-w-0 justify-between py-3 whitespace-normal ${row.id === "publish" ? "border-brand/50 bg-brand/5 hover:bg-brand/10" : ""}`}
                    onClick={row.onClick}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <row.icon className={`size-4 ${row.id === "publish" ? "text-brand" : "text-muted-foreground"}`} />
                      <span className="min-w-0 text-left">
                        <span className="block font-medium">{row.label}</span>
                        <span className="block text-xs font-normal break-words text-muted-foreground">{row.hint}</span>
                      </span>
                    </span>
                    <Badge variant={row.alert ? "default" : "secondary"} className={row.id === "publish" ? "bg-brand text-brand-foreground" : undefined}>{row.count}</Badge>
                  </Button>
                ))
              )}
            </CardContent>
          </Card>

          {openFindRequests.length > 0 && (
            <Card id="find-requests" className="scroll-mt-24">
              <CardHeader>
                <CardTitle>Find Requests</CardTitle>
                <CardDescription>Open requests from the shop form, newest first.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 pt-0">
                {openFindRequests.map((r) => (
                  <div key={r.id} className="grid gap-1 border-b pb-4 last:border-b-0 last:pb-0">
                    <div className="flex min-w-0 flex-wrap items-baseline gap-x-3">
                      <span className="min-w-0 flex-1 text-sm font-semibold">{r.looking_for}</span>
                      {r.max_price !== null && (
                        <span className="shrink-0 text-sm font-semibold tabular-nums">up to ${Number(r.max_price).toLocaleString("en-AU", { maximumFractionDigits: 0 })}</span>
                      )}
                    </div>
                    <p className="text-sm break-words text-muted-foreground">
                      {r.name} · <a className="underline-offset-2 hover:underline" href={`mailto:${r.email}`}>{r.email}</a>
                      {r.phone ? ` · ${r.phone}` : ""}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {[r.category, `${r.condition} condition`, new Date(r.created_at).toLocaleDateString("en-AU", { day: "numeric", month: "short" })]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    {r.details && <p className="text-sm text-muted-foreground">{r.details}</p>}
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      {r.status === "awaiting-payment" ? (
                        <>
                          <Badge className="bg-brand text-brand-foreground">Found — awaiting payment</Badge>
                          <Button size="sm" variant="outline" onClick={() => void setFindRequestStatus(r.id, "paid")}>
                            Paid
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => void setFindRequestStatus(r.id, "open")}>
                            Back to open
                          </Button>
                        </>
                      ) : (
                        <Button size="sm" variant="outline" onClick={() => void setFindRequestStatus(r.id, "awaiting-payment")}>
                          Found it
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" onClick={() => void setFindRequestStatus(r.id, "closed")}>
                        Close
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Pipeline — where stock sits between shot and sold. */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 sm:gap-5">
            {pipeline.map((stage) => (
              <button
                key={stage.label}
                type="button"
                onClick={stage.onClick}
                className="rounded-xl bg-card px-5 py-4 text-left ring-1 ring-foreground/10 transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span className="block text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  {stage.label}
                </span>
                <span className="mt-1 block text-2xl font-semibold tabular-nums">{stage.count}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{stage.hint}</span>
              </button>
            ))}
          </div>

          {/* Goal + money, compact. */}
          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="text-xs tracking-wide uppercase">
                Sold towards the $50,000 goal
              </CardDescription>
              <button
                type="button"
                onClick={() => jumpToChip("sold")}
                className="group w-fit text-left"
                aria-label="View sold items"
              >
                <CardTitle className="flex items-center gap-2 text-3xl tabular-nums sm:text-4xl">
                  {aud(dashboard.totalSold)}
                  <ArrowRight className="size-5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                </CardTitle>
              </button>
            </CardHeader>
            <CardContent className="grid gap-4 pt-0">
              <Progress value={progressPct} className="h-2.5 [&_[data-slot=progress-indicator]]:bg-brand" aria-label={`${progressPct.toFixed(1)}% of goal`} />
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                <span className="font-medium">{progressPct.toFixed(1)}% there</span>
                <span className="text-muted-foreground">{aud(GOAL - dashboard.totalSold)} to go</span>
                <span className="text-muted-foreground">2027 goal</span>
              </div>
              <div className="grid grid-cols-2 gap-4 border-t pt-4 sm:grid-cols-4">
                <button type="button" onClick={() => jumpToChip("listed")} className="group text-left">
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">On the shelf <ArrowRight className="size-3 opacity-0 transition-opacity group-hover:opacity-100" /></p>
                  <p className="mt-0.5 font-semibold tabular-nums">
                    {GOAL - dashboard.totalSold > 0
                      ? `${Math.min(999, Math.round((dashboard.totalListedValue / (GOAL - dashboard.totalSold)) * 100))}%`
                      : "—"}
                    <span className="font-normal text-muted-foreground"> of what&apos;s left to sell</span>
                  </p>
                </button>
                <button type="button" onClick={() => jumpToChip("listed")} className="group text-left">
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">Listed value <ArrowRight className="size-3 opacity-0 transition-opacity group-hover:opacity-100" /></p>
                  <p className="mt-0.5 font-semibold tabular-nums">{aud(dashboard.totalListedValue)}</p>
                </button>
                <button type="button" onClick={() => jumpToChip("all")} className="group text-left">
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">Stock cost <ArrowRight className="size-3 opacity-0 transition-opacity group-hover:opacity-100" /></p>
                  <p className="mt-0.5 font-semibold tabular-nums">{aud(dashboard.totalStockCost)}</p>
                </button>
                <button type="button" onClick={() => jumpToChip("sold")} className="group text-left">
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">Profit <ArrowRight className="size-3 opacity-0 transition-opacity group-hover:opacity-100" /></p>
                  <p className="mt-0.5 font-semibold tabular-nums">
                    {aud(dashboard.profit)}
                    {dashboard.totalSold > 0 && (
                      <span className="font-normal text-muted-foreground">
                        {" "}· {dashboard.marginPct.toFixed(0)}% margin
                      </span>
                    )}
                  </p>
                </button>
              </div>
            </CardContent>
          </Card>

          {/* Sales + recent, side by side on desktop. */}
          <div className="grid gap-6 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <CardHeader>
                <button type="button" onClick={() => jumpToChip("sold")} className="group w-fit text-left">
                  <CardTitle className="flex items-center gap-1.5">
                    Sales history
                    <ArrowRight className="size-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                  </CardTitle>
                </button>
                <CardDescription>
                  Sold price by month.{dashboard.totalSold === 0 ? " The bars fill in as sales land." : ""}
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
                        className="w-full max-w-10 rounded-t-md bg-brand transition-all"
                        style={{ height: `${Math.max(2, (m.total / maxMonthly) * 100)}%` }}
                        title={`${m.label}: ${aud(m.total)}`}
                      />
                      <span className="text-xs text-muted-foreground">{m.label}{m === dashboard.monthlySold[dashboard.monthlySold.length - 1] ? " · so far" : ""}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <button type="button" onClick={() => jumpToChip("sold")} className="group w-fit text-left">
                  <CardTitle className="flex items-center gap-1.5">
                    Recently sold
                    <ArrowRight className="size-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                  </CardTitle>
                </button>
                <CardDescription>Latest sales, most recent first.</CardDescription>
              </CardHeader>
              <CardContent className="pt-0">
                {dashboard.recentSold.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No sales recorded yet.</p>
                ) : (
                  <div className="grid">
                    {dashboard.recentSold.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => openItem(item.id)}
                        className="flex min-w-0 items-baseline gap-3 border-b py-2.5 text-left last:border-b-0 hover:bg-muted/40"
                      >
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">{item.title}</span>
                        <span className="shrink-0 text-sm tabular-nums">{aud(item.soldPrice)}</span>
                        <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                          {aud(realisedProfit(item))} profit
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Insights — what to buy more of, where it sells, what's ageing. */}
          <div className="grid gap-6 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <CardHeader>
                <CardTitle>By category</CardTitle>
                <CardDescription>Sold, profit and time to sell — the buying brief.</CardDescription>
              </CardHeader>
              <CardContent className="pt-0">
                {dashboard.catPerf.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Fills in as stock and sales land.</p>
                ) : (
                  <div className="grid gap-4">
                    {dashboard.catPerf.map((c) => {
                      const max = Math.max(1, ...dashboard.catPerf.map((x) => x.soldAmt));
                      return (
                        <div key={c.category} className="grid gap-1">
                          <div className="flex min-w-0 items-baseline gap-3">
                            <span className="min-w-0 flex-1 truncate text-sm font-medium">{c.category}</span>
                            <span className="shrink-0 text-sm font-semibold tabular-nums">{aud(c.profitAmt)} profit</span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-foreground/10">
                            <div className="h-full rounded-full bg-brand" style={{ width: `${Math.max(2, (c.soldAmt / max) * 100)}%` }} />
                          </div>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            {aud(c.soldAmt)} sold{c.margin !== null ? ` · ${c.margin.toFixed(0)}% margin` : ""}
                            {c.avgDays !== null ? ` · ${c.avgDays}d to sell` : ""} · {c.stockCount} in stock
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="grid content-start gap-6 lg:col-span-2">
              <Card>
                <CardHeader>
                  <CardTitle>By platform</CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="grid gap-4">
                    {dashboard.platformPerf.map((pl) => {
                      const max = Math.max(1, ...dashboard.platformPerf.map((x) => x.soldAmt));
                      return (
                        <div key={pl.platform} className="grid gap-1">
                          <div className="flex min-w-0 items-baseline gap-3">
                            <span className="min-w-0 flex-1 truncate text-sm font-medium">{pl.platform}</span>
                            <span className="shrink-0 text-sm font-semibold tabular-nums">{aud(pl.profitAmt)} profit</span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-foreground/10">
                            <div className="h-full rounded-full bg-foreground" style={{ width: `${Math.max(2, (pl.soldAmt / max) * 100)}%` }} />
                          </div>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            {aud(pl.soldAmt)} sold · {pl.listedCount} listed
                          </p>
                        </div>
                      );
                    })}
                    {dashboard.realisation !== null && (
                      <p className="border-t pt-3 text-sm text-muted-foreground">
                        Prices realise <span className="font-semibold text-foreground">{dashboard.realisation.toFixed(0)}%</span> of asking.
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Listed stock ageing</CardTitle>
                  <CardDescription>Asking value by days listed.</CardDescription>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="grid gap-4">
                    {dashboard.ageing.map((b) => {
                      const max = Math.max(1, ...dashboard.ageing.map((x) => x.value));
                      const hot = b.min >= 61 && b.count > 0;
                      return (
                        <button
                          key={b.label}
                          type="button"
                          onClick={() => jumpToChip(b.min >= 31 ? "stale" : "listed")}
                          className="grid gap-1 text-left"
                        >
                          <span className="flex min-w-0 items-baseline gap-3">
                            <span className={`min-w-0 flex-1 truncate text-sm font-medium ${hot ? "text-brand" : ""}`}>{b.label}</span>
                            <span className="shrink-0 text-sm font-semibold tabular-nums">{aud(b.value)}</span>
                          </span>
                          <span className="block h-2 overflow-hidden rounded-full bg-foreground/10">
                            <span
                              className={`block h-full rounded-full ${hot ? "bg-brand" : "bg-foreground/60"}`}
                              style={{ width: `${b.value > 0 ? Math.max(2, (b.value / max) * 100) : 0}%` }}
                            />
                          </span>
                          <span className="text-xs text-muted-foreground tabular-nums">{b.count} items</span>
                        </button>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>

          {loaded && items.length === 0 && (
            <Card className="border-dashed">
              <CardContent className="grid justify-items-center gap-3 py-10 text-center">
                <h2 className="text-lg font-semibold">Your inventory is empty</h2>
                <p className="text-sm text-muted-foreground">
                  Shoot your first batch, or load the two sample finds so you can see the layout.
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <Button onClick={() => handleTabChange("shoot")}>
                    <Camera /> New shoot
                  </Button>
                  <Button variant="outline" onClick={loadSamples}>
                    Load 2 sample items
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => jumpToChip("all")}>
              View all stock <ArrowRight className="size-4" />
            </Button>
            <Button variant="ghost" onClick={exportCsv} disabled={items.length === 0}>
              <Download /> Export CSV
            </Button>
          </div>
        </section>

      ) : tab === "photos" ? (
        <section className="mt-6">
          {libraryMissing && (
            <Alert variant="destructive" className="mt-4">
              <TriangleAlert className="size-4" />
              <AlertTitle>Photo library table missing</AlertTitle>
              <AlertDescription>
                Re-run supabase/schema.sql in the Supabase SQL Editor, then reload this page.
              </AlertDescription>
            </Alert>
          )}
          <PhotoDropzone
            id="library-upload"
            label="Tap to upload photos, or drop them here"
            hint="They land in the library, ready to attach to items"
            uploading={uploadingLibrary}
            onFiles={handleLibraryFiles}
          />
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {(
              [
                ["all", `All (${library.length})`],
                ["unused", `Not used yet (${unusedLibraryCount})`],
                ["used", `Used (${library.length - unusedLibraryCount})`],
              ] as const
            ).map(([id, label]) => (
              <Button
                key={id}
                variant={libraryFilter === id ? "default" : "outline"}
                size="sm"
                className="rounded-full"
                onClick={() => setLibraryFilter(id)}
              >
                {label}
              </Button>
            ))}
            <span className="ml-auto flex gap-2">
              {librarySelect ? (
                <>
                  <Button variant="ghost" size="sm" onClick={() => setLibrarySelect(null)}>
                    Cancel
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={librarySelect.size === 0}
                    onClick={deleteSelectedLibraryPhotos}
                  >
                    Delete {librarySelect.size > 0 ? `(${librarySelect.size})` : ""}
                  </Button>
                </>
              ) : (
                <Button variant="outline" size="sm" className="rounded-full" onClick={() => setLibrarySelect(new Set())}>
                  Select
                </Button>
              )}
            </span>
          </div>
          {loaded && library.length === 0 && !uploadingLibrary && (
            <Card className="mt-4 border-dashed">
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No photos in the library yet. Upload a batch above — for example, everything from tomorrow’s
                shoot.
              </CardContent>
            </Card>
          )}
          <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-8">
            {library
              .filter((p) =>
                libraryFilter === "all"
                  ? true
                  : libraryFilter === "used"
                    ? usedPhotoUrls.has(p.url)
                    : !usedPhotoUrls.has(p.url),
              )
              .map((p) => {
                const owner = items.find((i) => i.photos.includes(p.url));
                return (
                  <span
                    key={p.id}
                    className={`group relative overflow-hidden rounded-lg border ${librarySelect?.has(p.id) ? "ring-2 ring-brand" : ""}`}
                  >
                    <a
                      href={p.url}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="View photo full size"
                      onClick={(e) => {
                        if (librarySelect) {
                          e.preventDefault();
                          setLibrarySelect((prev) => {
                            const next = new Set(prev);
                            if (next.has(p.id)) next.delete(p.id);
                            else next.add(p.id);
                            return next;
                          });
                        }
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.url} alt="Library photo" loading="lazy" className="aspect-square w-full object-cover" />
                    </a>
                    {librarySelect && (
                      <span
                        className={`absolute top-1 left-1 flex size-6 items-center justify-center rounded-full text-xs font-bold ${librarySelect.has(p.id) ? "bg-brand text-brand-foreground" : "bg-black/45 text-white"}`}
                      >
                        {librarySelect.has(p.id) ? <Check className="size-3.5" /> : ""}
                      </span>
                    )}
                    {owner && !librarySelect && (
                      <button
                        type="button"
                        onClick={() => openItem(owner.id)}
                        title={owner.title}
                        className="absolute right-1 bottom-1 left-1 truncate rounded-md bg-black/65 px-1.5 py-1 text-left text-[11px] font-medium text-white"
                      >
                        {owner.title}
                      </button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="absolute top-1 right-1 size-7 rounded-full bg-black/45 text-white opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 max-lg:opacity-70 hover:bg-black/70 hover:text-white"
                      onClick={() => deleteLibraryPhoto(p)}
                      title="Remove from library"
                      aria-label="Remove photo from library"
                    >
                      <X className="size-3.5" />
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
            <div className="mt-6 grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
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

          <div className="mt-6 grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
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
                  <div className="flex aspect-[4/3] w-full items-center justify-center bg-white">
                    {item.photos.length > 0 ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.photos[0]}
                        alt={item.title}
                        loading="lazy"
                        className="h-full w-full object-contain p-2"
                      />
                    ) : (
                      <Camera className="size-8 text-neutral-300" aria-label="No photo yet" />
                    )}
                  </div>
                  <CardContent className="grid gap-1.5 px-4 pt-4 pb-4">
                    <h3 className="line-clamp-2 min-h-10 leading-snug font-semibold">{item.title}</h3>
                    <p className="text-sm">
                      <span className="font-semibold tabular-nums">
                        {item.status === "Sold" ? aud(item.soldPrice) : aud(item.askingPrice)}
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        {item.cost > 0 ? ` · paid ${aud(item.cost)}` : ""}
                        {listedDays !== null && item.status === "Listed" ? ` · ${listedDays}d listed` : ""}
                      </span>
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      {PLATFORM_NAMES.map((platform) => {
                        const status = item.platforms[platform]?.status;
                        const live = status === "Listed";
                        const soldOn = status === "Sold";
                        return (
                          <span key={platform} className="flex items-center gap-1" title={`${platform}: ${status ?? "Not listed"}`}>
                            <span
                              className={cn(
                                "size-2 rounded-full",
                                soldOn ? "bg-brand" : live ? "bg-emerald-500" : "bg-muted-foreground/30",
                              )}
                            />
                            {platform}
                          </span>
                        );
                      })}
                      {item.ebayDraftStatus === "draft" && (
                        <span className="font-medium text-brand">eBay draft</span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      <Badge variant={item.status === "Sold" ? "default" : "secondary"}>
                        {stageLabel(item)}
                      </Badge>
                      {item.isSample && <Badge variant="outline">Sample</Badge>}
                      {stale && (
                        <Badge className="bg-amber-100 text-amber-900 hover:bg-amber-100 dark:bg-amber-950 dark:text-amber-200 dark:hover:bg-amber-950">
                          Stale {listedDays}d
                        </Badge>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      <footer className="mt-12 flex items-center justify-between border-t pt-5 pb-28 text-[13px] text-muted-foreground lg:pb-8">
        <p>Nice Find · Workbench</p>
        <a href="/api/logout" className="font-medium text-brand underline-offset-4 hover:underline">
          Lock app
        </a>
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
        />
      </SidebarInset>
    </SidebarProvider>
  );
}
