"use client";

import { useEffect, useMemo, useState, type CSSProperties, type KeyboardEvent } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  Camera,
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Flag,
  Info,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  CATEGORIES,
  PLATFORM_NAMES,
  aud,
  daysListed,
  deriveItemStatus,
  earliestListedDate,
  emptyItem,
  emptyPlatforms,
  isStale,
  itemProfit,
  newItemId,
  newLibraryId,
  normaliseCategory,
  potentialProfit,
  withDerivedStatus,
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
  autoFocus?: boolean;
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
      autoFocus={props.autoFocus}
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


/** Segmented platform picker — the one choice a sale event ever asks. */
function PlatformChips(props: {
  value: PlatformName;
  onChange: (p: PlatformName) => void;
  order?: PlatformName[];
}) {
  const order = props.order ?? PLATFORM_NAMES;
  return (
    <div className="flex min-w-0 flex-wrap gap-1.5" role="group" aria-label="Platform">
      {order.map((p) => (
        <Button
          key={p}
          type="button"
          size="sm"
          variant={props.value === p ? "default" : "outline"}
          className="min-w-0 rounded-full whitespace-normal"
          aria-pressed={props.value === p}
          onClick={() => props.onChange(p)}
        >
          {p}
        </Button>
      ))}
    </div>
  );
}

/** Tap-to-edit text: looks like text until hover/focus, autosaves on
 *  blur/Enter, Escape reverts. Replaces the edit-form modal. */
function InlineText(props: {
  value: string;
  onSave: (value: string) => void;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  multiline?: boolean;
  type?: "text" | "date";
  ariaLabel: string;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(props.value);
  useEffect(() => {
    if (!editing) setText(props.value);
  }, [props.value, editing]);
  if (!editing) {
    return (
      <button
        type="button"
        aria-label={`Edit ${props.ariaLabel}`}
        title="Tap to edit"
        onClick={() => setEditing(true)}
        className={cn(
          "group/inline min-w-0 max-w-full text-left break-words whitespace-pre-wrap underline-offset-4 hover:underline hover:decoration-dotted focus-visible:underline",
          !props.value && "text-muted-foreground italic",
          props.className,
        )}
      >
        {props.value || props.placeholder || "—"}
        <Pencil className="ml-1.5 inline size-3.5 shrink-0 align-baseline text-muted-foreground opacity-0 transition-opacity group-hover/inline:opacity-100" />
      </button>
    );
  }
  const commit = () => {
    setEditing(false);
    if (text.trim() !== props.value) props.onSave(text.trim());
  };
  const shared = {
    autoFocus: true,
    value: text,
    "aria-label": props.ariaLabel,
    onChange: (e: { target: { value: string } }) => setText(e.target.value),
    onBlur: commit,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === "Enter" && !props.multiline) (e.target as HTMLElement).blur();
      if (e.key === "Escape") {
        setText(props.value);
        setEditing(false);
      }
    },
  };
  return props.multiline ? (
    <Textarea {...shared} rows={4} className={cn("min-w-0", props.inputClassName)} />
  ) : (
    <Input {...shared} type={props.type ?? "text"} className={cn("min-w-0", props.inputClassName)} />
  );
}

/** Tap-to-edit money, same contract as InlineText. */
function InlineMoney(props: {
  value: number;
  onSave: (value: number) => void;
  className?: string;
  ariaLabel: string;
  display?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  if (!editing) {
    return (
      <button
        type="button"
        aria-label={`Edit ${props.ariaLabel}`}
        title="Tap to edit"
        onClick={() => {
          setText(props.value ? String(props.value) : "");
          setEditing(true);
        }}
        className={cn(
          "group/inline min-w-0 text-left tabular-nums underline-offset-4 hover:underline hover:decoration-dotted focus-visible:underline",
          props.className,
        )}
      >
        {props.display ?? aud(props.value)}
        <Pencil className="ml-1.5 inline size-3.5 shrink-0 align-baseline text-muted-foreground opacity-0 transition-opacity group-hover/inline:opacity-100" />
      </button>
    );
  }
  const commit = () => {
    setEditing(false);
    const n = Number(text);
    if (Number.isFinite(n) && n >= 0 && n !== props.value) props.onSave(n);
  };
  return (
    <Input
      autoFocus
      type="number"
      inputMode="decimal"
      min="0"
      step="0.01"
      aria-label={props.ariaLabel}
      value={text}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLElement).blur();
        if (e.key === "Escape") setEditing(false);
      }}
      className="w-36 min-w-0"
    />
  );
}

function listedPlatforms(item: Item): PlatformName[] {
  return PLATFORM_NAMES.filter((p) => item.platforms[p]?.status === "Listed");
}

function soldPlatforms(item: Item): PlatformName[] {
  return PLATFORM_NAMES.filter((p) => item.platforms[p]?.status === "Sold");
}

/** "2026-12-29" → "29 Dec" (year added when it isn't this year). */
function fmtDate(iso: string): string {
  if (!iso) return "";
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  const opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };
  if (d.getFullYear() !== new Date().getFullYear()) opts.year = "numeric";
  return d.toLocaleDateString("en-AU", opts);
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
      status: "To photograph",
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
      status: "To photograph",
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
  const platforms = (row.platforms as Record<string, unknown> | null) || {};
  const merged = emptyPlatforms();
  for (const name of PLATFORM_NAMES) {
    if (platforms[name]) merged[name] = { ...merged[name], ...(platforms[name] as PlatformInfo) };
  }
  // Partial-sale bookkeeping rides inside the platforms jsonb (no schema change).
  const meta = (platforms._meta as { parentId?: string; costUnknown?: boolean } | undefined) || {};
  return withDerivedStatus({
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
    // Legacy stored status only breaks ties in deriveItemStatus.
    status: (row.status as ItemStatus) || "To photograph",
    createdAt: String(row.created_at ?? new Date().toISOString()),
    soldDate: row.sold_date ? String(row.sold_date).slice(0, 10) : "",
    priceNotes: String(row.price_notes ?? ""),
    platforms: merged,
    photos: Array.isArray(row.photos) ? (row.photos as string[]) : [],
    isSample: Boolean(row.is_sample ?? false),
    ebayOfferId: String(row.ebay_offer_id ?? ""),
    ebayDraftStatus: (row.ebay_draft_status as "" | "draft" | "published") || "",
    parentId: meta.parentId || undefined,
    costUnknown: meta.costUnknown || undefined,
  });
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
    // Stored status is always the derived value, so the shop feed
    // (which reads row.status) can never disagree with the platforms.
    status: deriveItemStatus(item),
    created_at: item.createdAt,
    sold_date: item.soldDate || null,
    price_notes: item.priceNotes,
    platforms: {
      ...item.platforms,
      ...(item.parentId || item.costUnknown
        ? { _meta: { parentId: item.parentId, costUnknown: item.costUnknown } }
        : {}),
    },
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

function csvCell(v: string | number): string {
  const s = String(v ?? "");
  return `"${s.replace(/"/g, '""')}"`;
}

// One plain-English stage per item, derived from platform states.
function stageLabel(item: Item): string {
  const status = deriveItemStatus(item);
  if (status === "Sold") return "Sold";
  if (status === "To photograph") return "Needs photo";
  if (status === "To list") return "Ready to list";
  const n = listedPlatforms(item).length;
  return n > 0 ? `Listed on ${n} place${n === 1 ? "" : "s"}` : "Listed";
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
  useEffect(() => {
    const item = items.find((i) => i.id === selectedId);
    setUrlDraft(item?.platforms[activePlatform]?.url ?? "");
    // Only re-seed when the item/platform changes, not on every save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, activePlatform]);
  const [uploading, setUploading] = useState(false);
  // Sale events (29 Dec redesign): picker → partial sheet; mark-sold sheet.
  const [salePickerOpen, setSalePickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState("");
  const [partialFor, setPartialFor] = useState<Item | "standalone" | null>(null);
  const [partialWhat, setPartialWhat] = useState("");
  const [partialAmount, setPartialAmount] = useState(0);
  const [partialPlatform, setPartialPlatform] = useState<PlatformName>("Marketplace");
  const [soldFor, setSoldFor] = useState<Item | null>(null);
  const [soldPlatform, setSoldPlatform] = useState<PlatformName>("Marketplace");
  const [soldPriceInput, setSoldPriceInput] = useState(0);
  // Three-field add item.
  const [addOpen, setAddOpen] = useState(false);
  const [addId, setAddId] = useState("");
  const [addTitle, setAddTitle] = useState("");
  const [addPaid, setAddPaid] = useState(0);
  const [addPhotos, setAddPhotos] = useState<string[]>([]);
  // Stock-card quick actions.
  const [cardMenuFor, setCardMenuFor] = useState<Item | null>(null);
  const [priceEditFor, setPriceEditFor] = useState<Item | null>(null);
  const [priceEditValue, setPriceEditValue] = useState(0);
  // Sell-panel listing URL is a draft until Mark listed is tapped.
  const [urlDraft, setUrlDraft] = useState("");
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
          if (raw)
            setItems(
              (JSON.parse(raw) as Item[]).map((i) =>
                withDerivedStatus({ ...emptyItem(), ...i, platforms: { ...emptyPlatforms(), ...i.platforms } }),
              ),
            );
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
    const unsold = items.filter((i) => deriveItemStatus(i) !== "Sold");
    const sold = items.filter((i) => deriveItemStatus(i) === "Sold" || i.soldPrice > 0);
    const totalStockCost = unsold.reduce((s, i) => s + (i.cost || 0), 0);
    const totalListedValue = items
      .filter((i) => deriveItemStatus(i) === "Listed")
      .reduce((s, i) => s + (i.askingPrice || 0), 0);
    const totalSold = sold.reduce((s, i) => s + (i.soldPrice || 0), 0);
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    const soldThisWeek = sold
      .filter((i) => i.soldDate && new Date(i.soldDate) >= weekAgo)
      .reduce((s, i) => s + (i.soldPrice || 0), 0);
    const profit = sold.reduce((s, i) => s + (itemProfit(i) ?? 0), 0);
    const knownCostSold = sold.filter((i) => itemProfit(i) !== null).reduce((s, i) => s + (i.soldPrice || 0), 0);
    const staleCount = items.filter((i) => isStale(i)).length;
    const needsPhoto = items.filter((i) => deriveItemStatus(i) === "To photograph").length;
    const toList = items.filter((i) => deriveItemStatus(i) === "To list").length;
    const listedCount = items.filter((i) => deriveItemStatus(i) === "Listed").length;
    const unpriced = items.filter((i) => deriveItemStatus(i) !== "Sold" && i.askingPrice <= 0).length;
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
      const cat = items.filter((i) => i.category === c && deriveItemStatus(i) !== "Sold");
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
      .filter((i) => deriveItemStatus(i) === "To photograph")
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .slice(0, 5);
    const recentSold = [...sold]
      .sort((a, b) => (b.soldDate || "").localeCompare(a.soldDate || ""))
      .slice(0, 5);
    // Category performance: the buying brief.
    const catPerf = CATEGORIES.map((c) => {
      const catSold = sold.filter((i) => i.category === c);
      const catStock = items.filter((i) => i.category === c && deriveItemStatus(i) !== "Sold");
      const soldAmt = catSold.reduce((sum, i) => sum + (i.soldPrice || 0), 0);
      const profitAmt = catSold.reduce((sum, i) => sum + (itemProfit(i) ?? 0), 0);
      const knownSoldAmt = catSold.filter((i) => itemProfit(i) !== null).reduce((sum, i) => sum + (i.soldPrice || 0), 0);
      const days = catSold
        .map((i) => {
          const listed = PLATFORM_NAMES.map((pl) => i.platforms[pl]?.listedDate).filter(Boolean).sort()[0];
          if (!listed || !i.soldDate) return null;
          return Math.max(0, Math.round((new Date(i.soldDate).getTime() - new Date(listed).getTime()) / 86400000));
        })
        .filter((d): d is number => d !== null);
      return {
        category: c, soldCount: catSold.length, soldAmt, profitAmt,
        margin: knownSoldAmt > 0 ? (profitAmt / knownSoldAmt) * 100 : null,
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
        profitAmt: there.reduce((sum, i) => sum + (itemProfit(i) ?? 0), 0),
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
        return deriveItemStatus(i) === "Listed" && d !== null && d >= b.min && d <= b.max;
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
    const marginPct = knownCostSold > 0 ? (profit / knownCostSold) * 100 : 0;
    return {
      totalStockCost, totalListedValue, totalSold, soldThisWeek, profit, staleCount,
      soldCount: sold.length, needsPhoto, toList, listedCount,
      monthlySold, byCategory, byPlatform, staleItems, needsPhotoItems, recentSold,
      weeksToGo, pacePct, marginPct, unpriced, ebayDrafts, catPerf, platformPerf, ageing, realisation,
    };
  }, [items]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = items.filter((i) => {
      if (catFilter !== "All" && i.category !== catFilter) return false;
      if (chip === "needs-photo" && deriveItemStatus(i) !== "To photograph") return false;
      if (chip === "to-list" && deriveItemStatus(i) !== "To list") return false;
      if (chip === "listed" && deriveItemStatus(i) !== "Listed") return false;
      if (chip === "sold" && deriveItemStatus(i) !== "Sold") return false;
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

  const listedItemsCount = items.filter((i) => deriveItemStatus(i) === "Listed").length;

  /** Every write funnels through here: status is re-derived before the
   *  row is built, so stored status can never disagree with platforms. */
  async function saveItem(raw: Item) {
    const item = withDerivedStatus(raw);
    const supabase = getSupabase();
    if (supabase) {
      const { error: err } = await supabase.from("items").upsert(toRow(item));
      if (err) {
        setError(`Could not save to Supabase: ${err.message}`);
        toast.error("Could not save — check your connection and try again.");
        return false;
      }
    }
    setItems((prev) => {
      const exists = prev.some((i) => i.id === item.id);
      return exists ? prev.map((i) => (i.id === item.id ? item : i)) : [item, ...prev];
    });
    return true;
  }

  /** Inline edit: save one patch, stay put, only speak up on error. */
  function saveField(item: Item, patch: Partial<Item>) {
    void saveItem({ ...item, ...patch });
  }

  /** Delete a row without the confirm/toast ceremony — undo paths only. */
  async function deleteItemRecord(id: string) {
    const supabase = getSupabase();
    if (supabase) {
      const { error: err } = await supabase.from("items").delete().eq("id", id);
      if (err) {
        setError(`Could not delete from Supabase: ${err.message}`);
        return false;
      }
    }
    setItems((prev) => prev.filter((i) => i.id !== id));
    return true;
  }

  function openPartialSale(parent: Item | "standalone") {
    setSalePickerOpen(false);
    setCardMenuFor(null);
    setPartialWhat("");
    setPartialAmount(0);
    setPartialPlatform("Marketplace");
    setPartialFor(parent);
  }

  /** The quick-add replacement: a buyer picked pieces out of a bundle.
   *  Two fields in; child sale record + stale flag on the parent out. */
  async function recordPartialSale() {
    if (!partialFor || !partialWhat.trim() || partialAmount <= 0) return;
    const parent = partialFor === "standalone" ? null : partialFor;
    const today = todayLocal();
    const child: Item = {
      ...emptyItem(),
      title: partialWhat.trim(),
      category: parent?.category ?? "Other Vintage",
      eraBrand: parent?.eraBrand ?? "",
      cost: 0,
      costUnknown: true,
      parentId: parent?.id,
      askingPrice: 0,
      soldPrice: partialAmount,
      soldDate: today,
      platforms: {
        ...emptyPlatforms(),
        [partialPlatform]: { status: "Sold", listedDate: "", url: "" },
      },
    };
    if (!(await saveItem(child))) return;
    let parentSnapshot: Item | null = null;
    if (parent) {
      const toFlag = listedPlatforms(parent).includes(partialPlatform)
        ? [partialPlatform]
        : listedPlatforms(parent);
      if (toFlag.length > 0) {
        parentSnapshot = parent;
        const platforms = { ...parent.platforms };
        for (const p of toFlag) platforms[p] = { ...platforms[p], staleSince: today };
        await saveItem({ ...parent, platforms });
      }
    }
    setPartialFor(null);
    toast.success(`Recorded ${aud(partialAmount)} sale on ${partialPlatform}`, {
      duration: 10000,
      action: {
        label: "Undo",
        onClick: () => {
          void (async () => {
            await deleteItemRecord(child.id);
            if (parentSnapshot) await saveItem(parentSnapshot);
          })();
        },
      },
    });
  }

  function openSoldSheet(item: Item) {
    setCardMenuFor(null);
    const listed = listedPlatforms(item);
    setSoldPlatform(listed[0] ?? "Marketplace");
    setSoldPriceInput(item.askingPrice);
    setSoldFor(item);
  }

  /** One event, every consequence: platform Sold, date stamped, other
   *  live listings flagged for takedown, shop drops it via derived status. */
  async function confirmSold() {
    if (!soldFor || soldPriceInput <= 0) return;
    const snapshot = soldFor;
    const platforms = { ...snapshot.platforms };
    for (const p of PLATFORM_NAMES) {
      if (p === soldPlatform) {
        platforms[p] = { ...platforms[p], status: "Sold", needsTakedown: undefined, staleSince: undefined };
      } else if (platforms[p].status === "Listed") {
        platforms[p] = { ...platforms[p], needsTakedown: true };
      }
    }
    const ok = await saveItem({
      ...snapshot,
      platforms,
      soldPrice: soldPriceInput,
      soldDate: todayLocal(),
    });
    if (!ok) return;
    setSoldFor(null);
    toast.success(`Sold on ${soldPlatform} for ${aud(soldPriceInput)}`, {
      duration: 10000,
      action: { label: "Undo", onClick: () => void saveItem(snapshot) },
    });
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

  /** Platform changes save the whole item (status re-derived, _meta kept)
   *  rather than patching the platforms column alone. */
  async function updatePlatform(item: Item, platform: PlatformName, patch: Partial<PlatformInfo>) {
    return saveItem({
      ...item,
      platforms: { ...item.platforms, [platform]: { ...item.platforms[platform], ...patch } },
    });
  }

  /** Patch one item in local state (the eBay API routes already saved it
   *  to Supabase — this just keeps the screen in step). */
  function patchItem(id: string, patch: Partial<Item>) {
    setItems((prev) =>
      prev.map((i) => (i.id === id ? withDerivedStatus({ ...i, ...patch }) : i)),
    );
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

  /** Upload files for an item (or a not-yet-saved add), return their URLs. */
  async function uploadFiles(files: FileList | null, ownerId: string): Promise<string[]> {
    if (!files || files.length === 0) return [];
    setUploading(true);
    const urls: string[] = [];
    for (const file of Array.from(files)) {
      const resized = await resizeImageFile(file);
      if (isSupabaseConfigured) {
        const uploaded = await uploadPhotoToSupabase(ownerId, resized);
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
    setUploading(false);
    return urls;
  }

  async function addPhotosToItem(item: Item, files: FileList | null) {
    const urls = await uploadFiles(files, item.id);
    if (urls.length > 0) saveField(item, { photos: [...item.photos, ...urls] });
  }

  function removeItemPhoto(item: Item, index: number) {
    const snapshot = item;
    saveField(item, { photos: item.photos.filter((_, j) => j !== index) });
    setHeroIndex(0);
    toast.success("Photo removed", {
      duration: 10000,
      action: { label: "Undo", onClick: () => void saveItem(snapshot) },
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
        deriveItemStatus(i) === "Sold" ? (itemProfit(i) ?? "") : potentialProfit(i),
        i.source, i.dateBought, i.pickupLocation, deriveItemStatus(i), i.soldDate, i.priceNotes,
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
    setAddId(newItemId());
    setAddTitle("");
    setAddPaid(0);
    setAddPhotos([]);
    setError("");
    setAddOpen(true);
  }

  async function createAddItem() {
    if (!addTitle.trim()) return;
    const item: Item = {
      ...emptyItem(),
      id: addId || newItemId(),
      title: addTitle.trim(),
      cost: addPaid,
      photos: addPhotos,
    };
    if (!(await saveItem(item))) return;
    setAddOpen(false);
    toast.success("Item added");
    openItem(item.id);
  }

  function jumpToChip(c: Chip) {
    // Clear search/category so the queue is not hidden behind a stale filter.
    setSearch("");
    setCatFilter("All");
    setChip(c);
    setTab("stock");
    setSelectedId(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /** Open an item's detail from a dashboard row. */
  function openItem(id: string) {
    const item = items.find((i) => i.id === id);
    setSelectedId(id);
    setActivePlatform(item ? (listedPlatforms(item)[0] ?? soldPlatforms(item)[0] ?? "eBay") : "eBay");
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
  // Listing hygiene from sale events: stale bundle listings + takedowns.
  const staleListings = items.flatMap((item) =>
    PLATFORM_NAMES.filter((p) => item.platforms[p]?.staleSince).map((p) => ({
      item,
      platform: p,
      since: item.platforms[p].staleSince as string,
    })),
  );
  const takedowns = items.flatMap((item) =>
    PLATFORM_NAMES.filter((p) => item.platforms[p]?.needsTakedown).map((p) => ({ item, platform: p })),
  );
  const needsYou = [
    ...takedowns.map(({ item, platform }) => ({
      id: `takedown-${item.id}-${platform}`,
      label: `Take down the ${platform} listing`,
      hint: item.title,
      count: undefined as number | undefined,
      icon: Flag,
      alert: true,
      pop: true,
      onClick: () => openItem(item.id),
    })),
    ...staleListings.map(({ item, platform, since }) => ({
      id: `stale-listing-${item.id}-${platform}`,
      label: `${platform} listing may be stale`,
      hint: `Part sold ${fmtDate(since)} — ${item.title}`,
      count: undefined as number | undefined,
      icon: TriangleAlert,
      alert: true,
      pop: true,
      onClick: () => openItem(item.id),
    })),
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
      pop: true,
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
    count?: number;
    icon: typeof Flag;
    alert: boolean;
    pop?: boolean;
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
      {error && (
        <Alert variant="destructive" className="mt-4">
          <TriangleAlert className="size-4" />
          <AlertTitle>Something went wrong</AlertTitle>
          <AlertDescription className="break-words">{error}</AlertDescription>
        </Alert>
      )}

      {/* Record sale — pick the bundle a buyer picked pieces out of. */}
      <Dialog open={salePickerOpen} onOpenChange={setSalePickerOpen}>
        <DialogContent className="w-full max-w-[calc(100%-1rem)] min-w-0 sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Record a sale</DialogTitle>
          </DialogHeader>
          <div className="relative min-w-0">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              autoFocus
              value={pickerSearch}
              onChange={(e) => setPickerSearch(e.target.value)}
              placeholder="Search bundles…"
              aria-label="Search bundles"
              className="pl-9"
            />
          </div>
          <div className="grid max-h-[50dvh] min-w-0 gap-1 overflow-y-auto">
            {(() => {
              const q = pickerSearch.trim().toLowerCase();
              const rows = items
                .filter((item) => deriveItemStatus(item) !== "Sold")
                .filter((item) => !q || `${item.title} ${item.category}`.toLowerCase().includes(q))
                .sort((a, b) => {
                  const la = deriveItemStatus(a) === "Listed" ? 0 : 1;
                  const lb = deriveItemStatus(b) === "Listed" ? 0 : 1;
                  return la - lb || a.title.localeCompare(b.title);
                })
                .slice(0, 60);
              return (
                <>
                  {rows.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openPartialSale(item)}
                      className="flex min-w-0 items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-white ring-1 ring-foreground/10">
                        {item.photos.length > 0 ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={item.photos[0]} alt="" loading="lazy" className="h-full w-full object-contain p-0.5" />
                        ) : (
                          <Camera className="size-5 text-neutral-300" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{item.title}</span>
                        <span className="flex flex-wrap items-center gap-x-2.5 text-xs text-muted-foreground">
                          {PLATFORM_NAMES.map((platform) => (
                            <span key={platform} className="flex items-center gap-1">
                              <span
                                className={cn(
                                  "size-1.5 rounded-full",
                                  item.platforms[platform]?.status === "Listed"
                                    ? "bg-emerald-500"
                                    : "bg-muted-foreground/30",
                                )}
                              />
                              {platform}
                            </span>
                          ))}
                        </span>
                      </span>
                      <span className="shrink-0 text-sm font-semibold tabular-nums">{aud(item.askingPrice)}</span>
                    </button>
                  ))}
                  {rows.length === 0 && (
                    <p className="px-2 py-3 text-sm text-muted-foreground">No bundles match.</p>
                  )}
                </>
              );
            })()}
            <button
              type="button"
              onClick={() => openPartialSale("standalone")}
              className="mt-1 flex min-w-0 items-center gap-3 rounded-lg border border-dashed px-3 py-3 text-left hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <Plus className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 text-sm font-medium break-words">Something else — not from a bundle</span>
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Sold part of this / standalone sale: two fields, one event. */}
      <Dialog open={partialFor !== null} onOpenChange={(open) => !open && setPartialFor(null)}>
        <DialogContent className="w-full max-w-[calc(100%-1rem)] min-w-0 sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {partialFor && partialFor !== "standalone" ? "Sold part of this" : "Record a sale"}
            </DialogTitle>
          </DialogHeader>
          {partialFor && partialFor !== "standalone" && (
            <p className="min-w-0 truncate text-sm text-muted-foreground" title={partialFor.title}>
              {partialFor.title}
            </p>
          )}
          <div className="grid min-w-0 gap-4">
            <div className="grid min-w-0 gap-1.5">
              <Label htmlFor="partial-what">What went</Label>
              <Input
                id="partial-what"
                autoFocus
                value={partialWhat}
                onChange={(e) => setPartialWhat(e.target.value)}
                placeholder="e.g. 4 carded Hot Wheels"
                className="min-w-0"
              />
            </div>
            <div className="grid min-w-0 gap-1.5">
              <Label htmlFor="partial-amount">How much</Label>
              <MoneyInput id="partial-amount" value={partialAmount} onChange={setPartialAmount} />
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-2">
              <PlatformChips value={partialPlatform} onChange={setPartialPlatform} />
              <span className="text-sm text-muted-foreground">· Sold · Today</span>
            </div>
          </div>
          <DialogFooter className="mx-0 mb-0">
            <Button
              className="w-full whitespace-normal sm:w-auto"
              disabled={!partialWhat.trim() || partialAmount <= 0}
              onClick={() => void recordPartialSale()}
            >
              Record {partialAmount > 0 ? `${aud(partialAmount)} ` : ""}sale
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Mark sold on a platform. */}
      <Dialog open={soldFor !== null} onOpenChange={(open) => !open && setSoldFor(null)}>
        <DialogContent className="w-full max-w-[calc(100%-1rem)] min-w-0 sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Mark sold</DialogTitle>
          </DialogHeader>
          {soldFor && (
            <>
              <p className="min-w-0 truncate text-sm text-muted-foreground" title={soldFor.title}>
                {soldFor.title}
              </p>
              <div className="grid min-w-0 gap-4">
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-2">
                  <PlatformChips
                    value={soldPlatform}
                    onChange={setSoldPlatform}
                    order={[
                      ...listedPlatforms(soldFor),
                      ...PLATFORM_NAMES.filter((p) => !listedPlatforms(soldFor).includes(p)),
                    ]}
                  />
                  <span className="text-sm text-muted-foreground">· Sold · Today</span>
                </div>
                <div className="grid min-w-0 gap-1.5">
                  <Label htmlFor="sold-price">Sold price</Label>
                  <MoneyInput id="sold-price" value={soldPriceInput} onChange={setSoldPriceInput} />
                </div>
              </div>
            </>
          )}
          <DialogFooter className="mx-0 mb-0">
            <Button
              className="w-full whitespace-normal sm:w-auto"
              disabled={soldPriceInput <= 0}
              onClick={() => void confirmSold()}
            >
              Confirm sale
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add item: title, paid, photo. Everything else is an event later. */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="w-full max-w-[calc(100%-1rem)] min-w-0 sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add item</DialogTitle>
          </DialogHeader>
          <div className="grid min-w-0 gap-4">
            <div className="grid min-w-0 gap-1.5">
              <Label htmlFor="add-title">Title</Label>
              <Input
                id="add-title"
                autoFocus
                value={addTitle}
                onChange={(e) => setAddTitle(e.target.value)}
                placeholder="e.g. Vintage ICE-BUSTERS Sno-Cone Maker"
                className="min-w-0"
              />
            </div>
            <div className="grid min-w-0 gap-1.5">
              <Label htmlFor="add-paid">Paid</Label>
              <MoneyInput id="add-paid" value={addPaid} onChange={setAddPaid} />
            </div>
            <div className="grid min-w-0 gap-2">
              <PhotoDropzone
                id="add-photo"
                compact
                label="Add a photo"
                uploading={uploading}
                onFiles={(files) =>
                  void uploadFiles(files, addId).then((urls) =>
                    setAddPhotos((prev) => [...prev, ...urls]),
                  )
                }
              />
              {addPhotos.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {addPhotos.map((photo, i) => (
                    <span key={i} className="flex size-14 items-center justify-center overflow-hidden rounded-lg bg-white ring-1 ring-foreground/10">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={photo} alt="" className="h-full w-full object-contain p-0.5" />
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
          <DialogFooter className="mx-0 mb-0">
            <Button
              className="w-full whitespace-normal sm:w-auto"
              disabled={!addTitle.trim()}
              onClick={() => void createAddItem()}
            >
              Add item
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Stock-card quick actions. */}
      <Dialog open={cardMenuFor !== null} onOpenChange={(open) => !open && setCardMenuFor(null)}>
        <DialogContent className="w-full max-w-[calc(100%-1rem)] min-w-0 sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="min-w-0 break-words">{cardMenuFor?.title}</DialogTitle>
          </DialogHeader>
          {cardMenuFor && (
            <div className="grid min-w-0 gap-2">
              {deriveItemStatus(cardMenuFor) !== "Sold" && (
                <>
                  <Button
                    className="w-full justify-start whitespace-normal"
                    onClick={() => openSoldSheet(cardMenuFor)}
                  >
                    {listedPlatforms(cardMenuFor).length === 1
                      ? `Sold on ${listedPlatforms(cardMenuFor)[0]}`
                      : "Mark sold"}
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full justify-start whitespace-normal"
                    onClick={() => openPartialSale(cardMenuFor)}
                  >
                    Sold part of this
                  </Button>
                </>
              )}
              <Button
                variant="outline"
                className="w-full justify-start whitespace-normal"
                onClick={() => {
                  setPriceEditValue(cardMenuFor.askingPrice);
                  setPriceEditFor(cardMenuFor);
                  setCardMenuFor(null);
                }}
              >
                Edit price
              </Button>
              <Button
                variant="ghost"
                className="w-full justify-start whitespace-normal"
                onClick={() => {
                  const id = cardMenuFor.id;
                  setCardMenuFor(null);
                  openItem(id);
                }}
              >
                Open item
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit asking price from a card. */}
      <Dialog open={priceEditFor !== null} onOpenChange={(open) => !open && setPriceEditFor(null)}>
        <DialogContent className="w-full max-w-[calc(100%-1rem)] min-w-0 sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Edit price</DialogTitle>
          </DialogHeader>
          {priceEditFor && (
            <>
              <p className="min-w-0 truncate text-sm text-muted-foreground" title={priceEditFor.title}>
                {priceEditFor.title}
              </p>
              <div className="grid min-w-0 gap-1.5">
                <Label htmlFor="price-edit">Asking price</Label>
                <MoneyInput id="price-edit" autoFocus value={priceEditValue} onChange={setPriceEditValue} />
              </div>
            </>
          )}
          <DialogFooter className="mx-0 mb-0">
            <Button
              className="w-full whitespace-normal sm:w-auto"
              onClick={() => {
                if (priceEditFor) saveField(priceEditFor, { askingPrice: priceEditValue });
                setPriceEditFor(null);
              }}
            >
              Save price
            </Button>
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
            <div className="min-w-0 max-w-3xl flex-1">
              <h2 className="text-2xl font-semibold tracking-tight text-balance">
                <InlineText
                  value={selected.title}
                  ariaLabel="title"
                  onSave={(title) => title && saveField(selected, { title })}
                />
              </h2>
              <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5 text-sm text-muted-foreground">
                {[selected.eraBrand, selected.condition].filter(Boolean).length > 0 && (
                  <span className="min-w-0 break-words">
                    {[selected.eraBrand, selected.condition].filter(Boolean).join(" · ")} ·
                  </span>
                )}
                <Select
                  value={selected.category}
                  onValueChange={(v) => v && saveField(selected, { category: v as Category })}
                >
                  <SelectTrigger aria-label="Category" className="h-8 w-auto min-w-0 border-none px-1.5 text-sm shadow-none">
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
              {selected.parentId &&
                (() => {
                  const parent = items.find((i) => i.id === selected.parentId);
                  return parent ? (
                    <button
                      type="button"
                      onClick={() => openItem(parent.id)}
                      className="mt-1 block min-w-0 max-w-full truncate text-left text-sm font-medium text-brand hover:underline"
                      title={parent.title}
                    >
                      Sold from {parent.title}
                    </button>
                  ) : null;
                })()}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Badge variant={deriveItemStatus(selected) === "Sold" ? "default" : "secondary"}>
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
          <div className="mt-4 flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1">
            {deriveItemStatus(selected) === "Sold" ? (
              <span className="text-3xl font-semibold tabular-nums">{aud(selected.soldPrice)}</span>
            ) : (
              <InlineMoney
                value={selected.askingPrice}
                ariaLabel="asking price"
                className="text-3xl font-semibold"
                onSave={(askingPrice) => saveField(selected, { askingPrice })}
              />
            )}
            <span className="min-w-0 text-sm break-words text-muted-foreground tabular-nums">
              {deriveItemStatus(selected) === "Sold"
                ? `sold${selected.soldDate ? ` ${fmtDate(selected.soldDate)}` : ""} · paid ${selected.costUnknown ? "—" : aud(selected.cost)} · profit ${itemProfit(selected) === null ? "—" : aud(itemProfit(selected) as number)}`
                : `asking · paid ${selected.costUnknown ? "—" : aud(selected.cost)}${selected.costUnknown ? "" : ` · ${aud(selected.askingPrice - selected.cost)} potential profit`}`}
            </span>
          </div>

          {/* Listing hygiene banners — cleared by hand, never auto. */}
          {(takedowns.some((t) => t.item.id === selected.id) ||
            staleListings.some((t) => t.item.id === selected.id)) && (
            <div className="mt-4 grid min-w-0 gap-2">
              {takedowns
                .filter((t) => t.item.id === selected.id)
                .map(({ platform }) => (
                  <div
                    key={`takedown-${platform}`}
                    className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-brand/50 bg-brand/5 px-4 py-3"
                  >
                    <p className="min-w-0 flex-1 text-sm font-medium break-words">
                      Take down the {platform} listing — sold elsewhere.
                    </p>
                    {selected.platforms[platform].url && (
                      <a
                        href={selected.platforms[platform].url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-brand hover:underline"
                      >
                        Open listing <ExternalLink className="size-3.5" />
                      </a>
                    )}
                    <Button
                      size="sm"
                      className="shrink-0 whitespace-normal"
                      onClick={() =>
                        void updatePlatform(selected, platform, {
                          status: "Draft",
                          listedDate: "",
                          needsTakedown: undefined,
                          staleSince: undefined,
                        })
                      }
                    >
                      Done
                    </Button>
                  </div>
                ))}
              {staleListings
                .filter((t) => t.item.id === selected.id)
                .map(({ platform, since }) => (
                  <div
                    key={`stale-${platform}`}
                    className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-brand/50 bg-brand/5 px-4 py-3"
                  >
                    <p className="min-w-0 flex-1 text-sm font-medium break-words">
                      {platform} listing may be stale — part sold {fmtDate(since)}.
                    </p>
                    {selected.platforms[platform].url && (
                      <a
                        href={selected.platforms[platform].url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-brand hover:underline"
                      >
                        Open listing <ExternalLink className="size-3.5" />
                      </a>
                    )}
                    <Button
                      size="sm"
                      className="shrink-0 whitespace-normal"
                      onClick={() => void updatePlatform(selected, platform, { staleSince: undefined })}
                    >
                      Listing updated
                    </Button>
                  </div>
                ))}
            </div>
          )}

          {/* Pieces sold out of this bundle, newest last. */}
          {items.some((i) => i.parentId === selected.id) && (
            <div className="mt-4 grid min-w-0 gap-1 text-sm">
              {items
                .filter((i) => i.parentId === selected.id)
                .sort((a, b) => (a.soldDate || "").localeCompare(b.soldDate || ""))
                .map((child) => (
                  <button
                    key={child.id}
                    type="button"
                    onClick={() => openItem(child.id)}
                    className="flex min-w-0 items-baseline gap-2 text-left hover:underline"
                  >
                    <span className="shrink-0 text-muted-foreground">Sold from this:</span>
                    <span className="min-w-0 flex-1 truncate font-medium">{child.title}</span>
                    <span className="shrink-0 tabular-nums">
                      {aud(child.soldPrice)}
                      {child.soldDate ? ` · ${fmtDate(child.soldDate)}` : ""}
                    </span>
                  </button>
                ))}
            </div>
          )}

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
                      <span key={i} className="group/thumb relative shrink-0">
                        <button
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
                        <button
                          type="button"
                          aria-label={`Remove photo ${i + 1}`}
                          title="Remove photo"
                          onClick={() => removeItemPhoto(selected, i)}
                          className="absolute -top-1.5 -right-1.5 flex size-6 items-center justify-center rounded-full bg-black/55 text-white opacity-70 transition-opacity group-hover/thumb:opacity-100 hover:bg-black/75 focus-visible:opacity-100"
                        >
                          <X className="size-3.5" />
                        </button>
                      </span>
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

              <PhotoDropzone
                id="item-photo-add"
                compact
                label="Add photos"
                uploading={uploading}
                onFiles={(files) => void addPhotosToItem(selected, files)}
              />

              {selected.description && (
                <div className="min-w-0 text-sm leading-relaxed">
                  <InlineText
                    multiline
                    value={selected.description}
                    ariaLabel="description"
                    onSave={(description) => saveField(selected, { description })}
                  />
                </div>
              )}

              <details className="group/details min-w-0 rounded-xl ring-1 ring-foreground/10">
                <summary className="cursor-pointer list-none px-4 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
                  More details
                  <span className="float-right text-muted-foreground transition-transform group-open/details:rotate-180">⌄</span>
                </summary>
                <div className="grid min-w-0 gap-3 border-t px-4 py-4 text-sm sm:grid-cols-2 [&>*]:min-w-0">
                  {!selected.description && (
                    <div className="grid min-w-0 gap-1 sm:col-span-2">
                      <span className="text-xs text-muted-foreground">Description</span>
                      <InlineText
                        multiline
                        value={selected.description}
                        placeholder="Add a description"
                        ariaLabel="description"
                        onSave={(description) => saveField(selected, { description })}
                      />
                    </div>
                  )}
                  <div className="grid min-w-0 gap-1">
                    <span className="text-xs text-muted-foreground">Paid</span>
                    <InlineMoney
                      value={selected.cost}
                      ariaLabel="paid"
                      display={selected.costUnknown ? "Unknown" : undefined}
                      onSave={(cost) => saveField(selected, { cost, costUnknown: undefined })}
                    />
                  </div>
                  <div className="grid min-w-0 gap-1">
                    <span className="text-xs text-muted-foreground">Era / brand</span>
                    <InlineText value={selected.eraBrand} placeholder="—" ariaLabel="era / brand" onSave={(eraBrand) => saveField(selected, { eraBrand })} />
                  </div>
                  <div className="grid min-w-0 gap-1">
                    <span className="text-xs text-muted-foreground">Condition</span>
                    <InlineText value={selected.condition} placeholder="—" ariaLabel="condition" onSave={(condition) => saveField(selected, { condition })} />
                  </div>
                  <div className="grid min-w-0 gap-1">
                    <span className="text-xs text-muted-foreground">Completeness</span>
                    <InlineText value={selected.completeness} placeholder="—" ariaLabel="completeness" onSave={(completeness) => saveField(selected, { completeness })} />
                  </div>
                  <div className="grid min-w-0 gap-1">
                    <span className="text-xs text-muted-foreground">Source</span>
                    <InlineText value={selected.source} placeholder="—" ariaLabel="source" onSave={(source) => saveField(selected, { source })} />
                  </div>
                  <div className="grid min-w-0 gap-1">
                    <span className="text-xs text-muted-foreground">Date bought</span>
                    <InlineText type="date" value={selected.dateBought} placeholder="—" ariaLabel="date bought" onSave={(dateBought) => saveField(selected, { dateBought })} />
                  </div>
                  <div className="grid min-w-0 gap-1">
                    <span className="text-xs text-muted-foreground">Pickup location</span>
                    <InlineText value={selected.pickupLocation} placeholder="—" ariaLabel="pickup location" onSave={(pickupLocation) => saveField(selected, { pickupLocation })} />
                  </div>
                  <div className="grid min-w-0 gap-1 sm:col-span-2">
                    <span className="text-xs text-muted-foreground">Price / comp notes</span>
                    <InlineText multiline value={selected.priceNotes} placeholder="—" ariaLabel="price notes" onSave={(priceNotes) => saveField(selected, { priceNotes })} />
                  </div>
                  {deriveItemStatus(selected) === "Sold" && (
                    <>
                      <div className="grid min-w-0 gap-1">
                        <span className="text-xs text-muted-foreground">Sold price</span>
                        <InlineMoney value={selected.soldPrice} ariaLabel="sold price" onSave={(soldPrice) => saveField(selected, { soldPrice })} />
                      </div>
                      <div className="grid min-w-0 gap-1">
                        <span className="text-xs text-muted-foreground">Sold date</span>
                        <InlineText type="date" value={selected.soldDate} placeholder="—" ariaLabel="sold date" onSave={(soldDate) => saveField(selected, { soldDate })} />
                      </div>
                    </>
                  )}
                </div>
              </details>
            </div>

            {/* Sell panel — copy-paste checklist per platform. */}
            {deriveItemStatus(selected) === "Sold" ? (
              <Card className="gap-3 bg-muted/50">
                <CardHeader className="pb-0">
                  <CardTitle>Sold</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-1.5 pt-0 text-sm">
                  <p>
                    <strong>{aud(selected.soldPrice)}</strong>
                    {selected.soldDate ? ` · ${fmtDate(selected.soldDate)}` : ""}
                    {(() => {
                      const soldOn = PLATFORM_NAMES.filter((p) => selected.platforms[p].status === "Sold");
                      return soldOn.length > 0 ? ` · via ${soldOn.join(", ")}` : "";
                    })()}
                  </p>
                  <p className="min-w-0 break-words text-muted-foreground tabular-nums">
                    Paid {selected.costUnknown ? "—" : aud(selected.cost)} · Profit{" "}
                    {itemProfit(selected) === null ? "—" : aud(itemProfit(selected) as number)}
                  </p>
                  {soldPlatforms(selected).some((p) => p === "eBay" || p === "Depop") && (
                    <div className="grid min-w-0 grid-cols-2 gap-3 pt-1 [&>*]:min-w-0">
                      <div className="grid min-w-0 gap-1">
                        <span className="text-xs text-muted-foreground">Postage</span>
                        <InlineMoney value={selected.postage} ariaLabel="postage" onSave={(postage) => saveField(selected, { postage })} />
                      </div>
                      <div className="grid min-w-0 gap-1">
                        <span className="text-xs text-muted-foreground">Fees</span>
                        <InlineMoney value={selected.fees} ariaLabel="fees" onSave={(fees) => saveField(selected, { fees })} />
                      </div>
                    </div>
                  )}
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

                        {/* Listing state — one event, no status form. */}
                        <div className="grid min-w-0 gap-3 border-t pt-4">
                          {info.status === "Listed" ? (
                            <>
                              <p className="min-w-0 text-sm break-words">
                                Listed{info.listedDate ? ` ${fmtDate(info.listedDate)}` : ""} on {p}
                              </p>
                              {info.url && (p === "eBay" || p === "Depop") && (
                                <p className="flex min-w-0 items-center gap-1.5 text-xs font-medium break-words text-emerald-600 dark:text-emerald-400">
                                  <Check className="size-3.5 shrink-0" /> Shows in the public shop
                                </p>
                              )}
                              {!info.url && (p === "eBay" || p === "Depop") && (
                                <div className="grid min-w-0 gap-2">
                                  <p className="text-xs break-words text-muted-foreground">
                                    Paste the listing link and it appears in the public shop.
                                  </p>
                                  <div className="flex min-w-0 gap-2">
                                    <Input
                                      value={urlDraft}
                                      onChange={(e) => setUrlDraft(e.target.value)}
                                      placeholder="Paste the live listing link"
                                      aria-label={`${p} listing URL`}
                                      className="min-w-0 flex-1"
                                    />
                                    <Button
                                      size="sm"
                                      className="shrink-0 whitespace-normal"
                                      disabled={!isListingUrl(urlDraft)}
                                      onClick={() => void updatePlatform(selected, p, { url: urlDraft.trim() })}
                                    >
                                      Save link
                                    </Button>
                                  </div>
                                </div>
                              )}
                              <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
                                {info.url && (
                                  <a
                                    href={info.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline"
                                  >
                                    Open listing <ExternalLink className="size-3.5" />
                                  </a>
                                )}
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="whitespace-normal text-muted-foreground"
                                  onClick={() =>
                                    void updatePlatform(selected, p, {
                                      status: "Draft",
                                      listedDate: "",
                                      needsTakedown: undefined,
                                      staleSince: undefined,
                                    })
                                  }
                                >
                                  End listing
                                </Button>
                              </div>
                            </>
                          ) : info.status === "Sold" ? (
                            <p className="min-w-0 text-sm break-words">
                              Sold{selected.soldDate ? ` ${fmtDate(selected.soldDate)}` : ""} on {p}
                            </p>
                          ) : (
                            <>
                              <p className="min-w-0 text-sm break-words text-muted-foreground">
                                Not listed on {p}
                              </p>
                              <div className="grid min-w-0 gap-1.5">
                                <Label htmlFor="listing-url">
                                  Listing URL{p === "Marketplace" ? " (optional)" : ""}
                                </Label>
                                <Input
                                  id="listing-url"
                                  value={urlDraft}
                                  onChange={(e) => setUrlDraft(e.target.value)}
                                  placeholder="Paste the live listing link"
                                  className="min-w-0"
                                />
                                {listedNeedsUrl(p, info.status, urlDraft) && (
                                  <p className="text-xs break-words text-muted-foreground">
                                    Paste the listing link to mark it Listed — it&apos;s what puts the item in the public shop.
                                  </p>
                                )}
                              </div>
                              <Button
                                className="w-full whitespace-normal"
                                disabled={listedNeedsUrl(p, info.status, urlDraft)}
                                onClick={() =>
                                  void updatePlatform(selected, p, {
                                    status: "Listed",
                                    listedDate: todayLocal(),
                                    url: urlDraft.trim(),
                                    needsTakedown: undefined,
                                    staleSince: undefined,
                                  })
                                }
                              >
                                Mark listed on {p}
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </CardContent>
              </Card>
            )}
          </div>

          <div className="sticky bottom-16 mt-8 flex flex-wrap items-center gap-2 border-t bg-background/95 py-3 backdrop-blur lg:bottom-0">
            {deriveItemStatus(selected) !== "Sold" && (
              <>
                <Button className="whitespace-normal" onClick={() => openSoldSheet(selected)}>
                  {listedPlatforms(selected).length === 1
                    ? `Sold on ${listedPlatforms(selected)[0]}`
                    : "Mark sold"}
                </Button>
                <Button variant="outline" className="whitespace-normal" onClick={() => openPartialSale(selected)}>
                  Sold part
                </Button>
              </>
            )}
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
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <CardTitle>Needs you</CardTitle>
                  <CardDescription>
                    {needsYou.length === 0
                      ? "Nothing waiting on you."
                      : `${needsYou.length} queue${needsYou.length === 1 ? "" : "s"} with work in them.`}
                  </CardDescription>
                </div>
                <Button
                  className="shrink-0 whitespace-normal"
                  onClick={() => {
                    setPickerSearch("");
                    setSalePickerOpen(true);
                  }}
                >
                  <Banknote /> Record sale
                </Button>
              </div>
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
                    className={`h-auto w-full min-w-0 justify-between py-3 whitespace-normal ${row.pop ? "border-brand/50 bg-brand/5 hover:bg-brand/10" : ""}`}
                    onClick={row.onClick}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <row.icon className={`size-4 shrink-0 ${row.pop ? "text-brand" : "text-muted-foreground"}`} />
                      <span className="min-w-0 text-left">
                        <span className="block font-medium">{row.label}</span>
                        <span className="block text-xs font-normal break-words text-muted-foreground">{row.hint}</span>
                      </span>
                    </span>
                    {row.count !== undefined && (
                      <Badge variant={row.alert ? "default" : "secondary"} className={row.pop ? "shrink-0 bg-brand text-brand-foreground" : "shrink-0"}>{row.count}</Badge>
                    )}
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
                          {itemProfit(item) === null ? "profit —" : `${aud(itemProfit(item) as number)} profit`}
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
          <div className="flex min-w-0 gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search your stock…"
                aria-label="Search stock"
                className="pl-9"
              />
            </div>
            <Button
              className="shrink-0 whitespace-normal"
              onClick={() => {
                setPickerSearch("");
                setSalePickerOpen(true);
              }}
            >
              <Banknote /> Record sale
            </Button>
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

          {loaded && items.length === 0 && (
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
                  onClick={() => openItem(item.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openItem(item.id);
                    }
                  }}
                >
                  <div className="relative flex aspect-[4/3] w-full items-center justify-center bg-white">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Actions for ${item.title}`}
                      title="Actions"
                      className="absolute top-1.5 right-1.5 z-10 size-8 rounded-full bg-black/45 text-white hover:bg-black/70 hover:text-white"
                      onClick={(e) => {
                        e.stopPropagation();
                        setCardMenuFor(item);
                      }}
                      onKeyDown={(e) => e.stopPropagation()}
                    >
                      <MoreHorizontal className="size-4" />
                    </Button>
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
                        {deriveItemStatus(item) === "Sold" ? aud(item.soldPrice) : aud(item.askingPrice)}
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        {item.cost > 0 ? ` · paid ${aud(item.cost)}` : ""}
                        {listedDays !== null && deriveItemStatus(item) === "Listed" ? ` · ${listedDays}d listed` : ""}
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
                      <Badge variant={deriveItemStatus(item) === "Sold" ? "default" : "secondary"}>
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
