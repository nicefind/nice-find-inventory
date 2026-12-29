"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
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
import { MoneyInput } from "@/components/money-input";
import { PlatformChips } from "@/components/platform-chips";
import { CopyButton } from "@/components/copy-button";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  SHOOT_STAGES,
  loadBatches,
  loadBatchesFromSupabase,
  loadShootItems,
  loadShootItemsFromSupabase,
  type ShootBatch,
  type ShootItem,
  type ShootStageId,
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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
  CONDITIONS,
  PLATFORM_NAMES,
  aud,
  daysListed,
  deriveItemStatus,
  earliestListedDate,
  emptyItem,
  emptyPlatforms,
  isSold,
  isStale,
  itemProfit,
  newItemId,
  newLibraryId,
  normaliseCategory,
  normaliseCondition,
  potentialProfit,
  todayLocal,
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
import { platformDescription, sanitizeStoredCopy } from "../lib/platformCopy";

const LOCAL_KEY = "nice-find-items-v1";
const LOCAL_LIBRARY_KEY = "nice-find-library-v1";
const GOAL = 50000;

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
          "group/inline min-h-11 min-w-0 max-w-full py-1 text-left break-words whitespace-pre-wrap underline-offset-4 hover:underline hover:decoration-dotted focus-visible:underline",
          !props.value && "text-muted-foreground italic",
          props.className,
        )}
      >
        {props.value || props.placeholder || "—"}
        <Pencil className="ml-1.5 inline size-3.5 shrink-0 align-baseline text-muted-foreground opacity-60" />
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
          "group/inline min-h-11 min-w-0 py-1 text-left tabular-nums underline-offset-4 hover:underline hover:decoration-dotted focus-visible:underline",
          props.className,
        )}
      >
        {props.display ?? aud(props.value)}
        <Pencil className="ml-1.5 inline size-3.5 shrink-0 align-baseline text-muted-foreground opacity-60" />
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
  const meta = (platforms._meta as { parentId?: string; costUnknown?: boolean; copy?: Item["copy"] } | undefined) || {};
  return withDerivedStatus({
    id: String(row.id ?? newItemId()),
    title: String(row.title ?? ""),
    description: String(row.description ?? ""),
    category: normaliseCategory(row.category),
    eraBrand: String(row.era_brand ?? ""),
    condition: normaliseCondition(String(row.condition ?? "")),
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
    copy: meta.copy || undefined,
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
      ...(item.parentId || item.costUnknown || item.copy
        ? { _meta: { parentId: item.parentId, costUnknown: item.costUnknown, copy: item.copy } }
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

function csvCell(v: string | number): string {
  const s = String(v ?? "");
  return `"${s.replace(/"/g, '""')}"`;
}

// One plain-English stage per item, derived from platform states.
function stageLabel(item: Item): string {
  const status = deriveItemStatus(item);
  if (status === "Sold") return "Sold";
  if (status !== "Listed" && item.photos.length > 0 && item.askingPrice <= 0) return "Needs price";
  if (status === "To photograph") return "Needs photo";
  if (status === "To list") return "Ready to list";
  const n = listedPlatforms(item).length;
  return n > 0 ? `Listed on ${n} place${n === 1 ? "" : "s"}` : "Listed";
}

type Chip = "all" | "needs-photo" | "needs-price" | "to-list" | "listed" | "sold" | "stale";

interface ConfirmState {
  title: string;
  description: string;
  actionLabel: string;
  action: () => void;
}

const CHIPS: { id: Chip; label: string }[] = [
  { id: "all", label: "All" },
  { id: "needs-photo", label: "Needs photo" },
  { id: "needs-price", label: "Needs price" },
  { id: "to-list", label: "Ready to list" },
  { id: "listed", label: "Listed" },
  { id: "sold", label: "Sold" },
  { id: "stale", label: "Stale (30+ days)" },
];

export default function Home() {
  const [items, setItems] = useState<Item[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const busyRef = useRef<string | null>(null);
  function claimBusy(key: string): boolean {
    if (busyRef.current) return false;
    busyRef.current = key;
    setBusy(key);
    return true;
  }
  function releaseBusy() {
    busyRef.current = null;
    setBusy(null);
  }
  const [search, setSearch] = useState("");
  const [chip, setChip] = useState<Chip>("all");
  const [catFilter, setCatFilter] = useState("All");
  const [platformFilter, setPlatformFilter] = useState<PlatformName | "All">("All");
  const [ageFilter, setAgeFilter] = useState<{ min: number; max: number; label: string } | null>(null);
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
  const [shootSnapshotLoaded, setShootSnapshotLoaded] = useState(false);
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
  const [partialDate, setPartialDate] = useState(todayLocal());
  const [soldFor, setSoldFor] = useState<Item | null>(null);
  const [soldPlatform, setSoldPlatform] = useState<PlatformName>("Marketplace");
  const [soldPriceInput, setSoldPriceInput] = useState(0);
  const [soldDateInput, setSoldDateInput] = useState(todayLocal());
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
  // One confirm dialog for every destructive action.
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  // Routing (#9): hash owns tab/item/batch/stage/chip/filters.
  const [shootRoute, setShootRoute] = useState<{ batchId: string | null; stage: ShootStageId }>({
    batchId: null,
    stage: "upload",
  });
  const [pendingNewShoot, setPendingNewShoot] = useState(false);
  const [attachPhoto, setAttachPhoto] = useState<LibraryPhoto | null>(null);
  const [attachSearch, setAttachSearch] = useState("");
  const [findBusy, setFindBusy] = useState<string | null>(null);
  const [fixLinkOpen, setFixLinkOpen] = useState(false);
  const scrollByHash = useRef(new Map<string, number>());
  const currentHash = useRef("");

  // Load items once. Failure is its own state with retry — never an
  // empty shop with sample offers into a real database (#3).
  const loadAll = useCallback(async () => {
    setLoaded(false);
    setLoadError("");
    const supabase = getSupabase();
    if (supabase) {
      const { data, error: err } = await supabase
        .from("items")
        .select("*")
        .order("created_at", { ascending: false });
      if (err) {
        setLoadError(`Could not load from Supabase: ${err.message}. Check your env vars and that supabase/schema.sql has been run.`);
        setLoaded(true);
        return;
      }
      setItems((data || []).map((r) => fromRow(r as Record<string, unknown>)));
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
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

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
    if (tab !== "dashboard" && tab !== "photos") return;
    let cancelled = false;
    (async () => {
      const [batches, shootItems] = await Promise.all([
        loadBatchesFromSupabase(),
        loadShootItemsFromSupabase(),
      ]);
      if (cancelled) return;
      setHomeBatches(batches ?? loadBatches());
      setHomeShootItems(shootItems ?? loadShootItems());
      setShootSnapshotLoaded(true);
      const supabase = getSupabase();
      if (supabase) {
        const { data, error: frErr } = await supabase
          .from("find_requests")
          .select("*")
          .order("created_at", { ascending: false });
        if (!cancelled && data) setFindRequests(data as typeof findRequests);
        if (!cancelled && frErr) setError(`Could not load Find Requests: ${frErr.message}`);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tab]);

  // Used = on a Stock item OR in a shoot batch/item (#15 truthful counts).
  const usedPhotoUrls = useMemo(() => new Set(items.flatMap((i) => i.photos)), [items]);
  const usedPhotoIds = useMemo(
    () =>
      new Set([
        ...homeShootItems.flatMap((i) => i.photoIds),
        ...homeBatches.flatMap((b) => b.photoIds),
      ]),
    [homeShootItems, homeBatches],
  );
  const photoUsed = useCallback(
    (photo: LibraryPhoto) => usedPhotoUrls.has(photo.url) || usedPhotoIds.has(photo.id),
    [usedPhotoUrls, usedPhotoIds],
  );
  const unusedLibraryCount = library.filter((p) => !photoUsed(p)).length;


  const dashboard = useMemo(() => {
    const unsold = items.filter((i) => !isSold(i));
    const sold = items.filter((i) => isSold(i));
    const totalStockCost = unsold.reduce((s, i) => s + (i.cost || 0), 0);
    const totalListedValue = items
      .filter((i) => deriveItemStatus(i) === "Listed")
      .reduce((s, i) => s + (i.askingPrice || 0), 0);
    const totalSold = sold.reduce((s, i) => s + (i.soldPrice || 0), 0);
    const profit = sold.reduce((s, i) => s + (itemProfit(i) ?? 0), 0);
    const knownCostSold = sold.filter((i) => itemProfit(i) !== null).reduce((s, i) => s + (i.soldPrice || 0), 0);
    const staleCount = items.filter((i) => isStale(i)).length;
    const needsPhoto = items.filter((i) => deriveItemStatus(i) === "To photograph").length;
    const toList = items.filter((i) => deriveItemStatus(i) === "To list").length;
    const listedCount = items.filter((i) => deriveItemStatus(i) === "Listed").length;
    const unpriced = items.filter((i) => deriveItemStatus(i) !== "Sold" && i.askingPrice <= 0).length;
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
    // Platform profit split (sold there). Listed counts exclude
    // sold-elsewhere takedown listings so Home numbers reconcile (#4);
    // sales with no platform recorded get their own row, not a silent gap.
    const platformPerf = PLATFORM_NAMES.map((pl) => {
      const there = sold.filter((i) => i.platforms[pl]?.status === "Sold");
      return {
        platform: pl as string, count: there.length,
        soldAmt: there.reduce((sum, i) => sum + (i.soldPrice || 0), 0),
        profitAmt: there.reduce((sum, i) => sum + (itemProfit(i) ?? 0), 0),
        listedCount: items.filter(
          (i) => deriveItemStatus(i) === "Listed" && i.platforms[pl]?.status === "Listed",
        ).length,
      };
    });
    const noPlatformSold = sold.filter(
      (i) => !PLATFORM_NAMES.some((pl) => i.platforms[pl]?.status === "Sold"),
    );
    if (noPlatformSold.length > 0) {
      platformPerf.push({
        platform: "No platform recorded",
        count: noPlatformSold.length,
        soldAmt: noPlatformSold.reduce((sum, i) => sum + (i.soldPrice || 0), 0),
        profitAmt: noPlatformSold.reduce((sum, i) => sum + (itemProfit(i) ?? 0), 0),
        listedCount: 0,
      });
    }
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
    const marginPct = knownCostSold > 0 ? (profit / knownCostSold) * 100 : 0;
    return {
      totalStockCost, totalListedValue, totalSold, profit, staleCount,
      soldCount: sold.length, needsPhoto, toList, listedCount,
      monthlySold, recentSold,
      marginPct, unpriced, catPerf, platformPerf, ageing, realisation,
    };
  }, [items]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = items.filter((i) => {
      if (catFilter !== "All" && i.category !== catFilter) return false;
      if (chip === "needs-photo" && deriveItemStatus(i) !== "To photograph") return false;
      if (chip === "needs-price" && (isSold(i) || i.askingPrice > 0)) return false;
      if (chip === "to-list" && deriveItemStatus(i) !== "To list") return false;
      if (chip === "listed" && deriveItemStatus(i) !== "Listed") return false;
      if (chip === "sold" && !isSold(i)) return false;
      if (chip === "stale" && !isStale(i)) return false;
      if (platformFilter !== "All") {
        const wanted = chip === "sold" ? "Sold" : "Listed";
        if (i.platforms[platformFilter]?.status !== wanted) return false;
        if (wanted === "Listed" && deriveItemStatus(i) !== "Listed") return false;
      }
      if (ageFilter) {
        const d = daysListed(i);
        if (deriveItemStatus(i) !== "Listed" || d === null || d < ageFilter.min || d > ageFilter.max)
          return false;
      }
      if (q) {
        const hay = [
          i.title, i.description, i.eraBrand, i.source, i.category, i.pickupLocation,
          i.condition, i.completeness, i.priceNotes,
          String(i.askingPrice || ""), String(i.soldPrice || ""),
          ...PLATFORM_NAMES.map((pl) => `${pl} ${i.platforms[pl]?.status ?? ""} ${i.platforms[pl]?.url ?? ""}`),
        ].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    list = [...list];
    if (sort === "newest") list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (sort === "title") list.sort((a, b) => a.title.localeCompare(b.title));
    if (sort === "price-high")
      list.sort((a, b) => (isSold(b) ? b.soldPrice : b.askingPrice) - (isSold(a) ? a.soldPrice : a.askingPrice));
    if (sort === "price-low")
      list.sort((a, b) => (isSold(a) ? a.soldPrice : a.askingPrice) - (isSold(b) ? b.soldPrice : b.askingPrice));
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
    // Sold rank by realised profit, unsold by potential — never mixed (#12).
    if (sort === "highest-profit")
      list.sort((a, b) => {
        const pa = isSold(a) ? (itemProfit(a) ?? 0) : potentialProfit(a);
        const pb = isSold(b) ? (itemProfit(b) ?? 0) : potentialProfit(b);
        return pb - pa;
      });
    return list;
  }, [items, search, catFilter, chip, sort, platformFilter, ageFilter]);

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
    setPartialDate(todayLocal());
    setPartialFor(parent);
  }

  /** The quick-add replacement: a buyer picked pieces out of a bundle.
   *  Two fields in; child sale record + stale flag on the parent out. */
  async function recordPartialSale() {
    if (!partialFor || !partialWhat.trim() || partialAmount <= 0) return;
    if (!claimBusy("partial-sale")) return;
    try {
      const parent = partialFor === "standalone" ? null : partialFor;
      const date = partialDate || todayLocal();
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
        soldDate: date,
        platforms: {
          ...emptyPlatforms(),
          [partialPlatform]: { status: "Sold", listedDate: "", url: "" },
        },
      };
      if (!(await saveItem(child))) return;
      let parentSnapshot: Item | null = null;
      let parentFlagFailed = false;
      if (parent) {
        const toFlag = listedPlatforms(parent).includes(partialPlatform)
          ? [partialPlatform]
          : listedPlatforms(parent);
        if (toFlag.length > 0) {
          parentSnapshot = parent;
          const platforms = { ...parent.platforms };
          for (const pl of toFlag) platforms[pl] = { ...platforms[pl], staleSince: date };
          // Checked, not ignored (#19): the sale stands, the flag failure is loud.
          if (!(await saveItem({ ...parent, platforms }))) parentFlagFailed = true;
        }
      }
      setPartialFor(null);
      if (parentFlagFailed && parent) {
        toast.error("Sale recorded, but the bundle's “part sold” flag did not save — open the bundle and check its listing.", {
          duration: 12000,
          action: { label: "Open bundle", onClick: () => openItem(parent.id) },
        });
        return;
      }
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
    } finally {
      releaseBusy();
    }
  }

  function openSoldSheet(item: Item) {
    setCardMenuFor(null);
    const listed = listedPlatforms(item);
    setSoldPlatform(listed[0] ?? "Marketplace");
    setSoldPriceInput(item.askingPrice);
    setSoldDateInput(todayLocal());
    setSoldFor(item);
  }

  /** One event, every consequence: platform Sold, date stamped, other
   *  live listings flagged for takedown, shop drops it via derived status. */
  async function confirmSold() {
    if (!soldFor || soldPriceInput <= 0) return;
    if (!claimBusy("mark-sold")) return;
    try {
      const snapshot = soldFor;
      const platforms = { ...snapshot.platforms };
      for (const pl of PLATFORM_NAMES) {
        if (pl === soldPlatform) {
          platforms[pl] = { ...platforms[pl], status: "Sold", needsTakedown: undefined, staleSince: undefined };
        } else if (platforms[pl].status === "Listed") {
          platforms[pl] = { ...platforms[pl], needsTakedown: true };
        }
      }
      const ok = await saveItem({
        ...snapshot,
        platforms,
        soldPrice: soldPriceInput,
        soldDate: soldDateInput || todayLocal(),
      });
      if (!ok) return;
      setSoldFor(null);
      toast.success(`Sold on ${soldPlatform} for ${aud(soldPriceInput)}`, {
        duration: 10000,
        action: { label: "Undo", onClick: () => void saveItem(snapshot) },
      });
    } finally {
      releaseBusy();
    }
  }

  /** Undo a sale after the toast is gone (#7). Sold platform returns to
   *  Listed when it was listed there (URL/date intact), else Not listed;
   *  takedown flags clear; sold price/date clear. Partial-sale records
   *  undo by deleting the record and clearing the parent flag. */
  async function undoSale(item: Item) {
    if (!claimBusy("undo-sale")) return;
    try {
      const snapshot = item;
      if (item.parentId) {
        const parent = items.find((i) => i.id === item.parentId) || null;
        const parentSnapshot = parent;
        if (!(await deleteItemRecord(item.id))) return;
        if (parent) {
          const platforms = { ...parent.platforms };
          let changed = false;
          for (const pl of PLATFORM_NAMES) {
            if (platforms[pl]?.staleSince) {
              platforms[pl] = { ...platforms[pl], staleSince: undefined };
              changed = true;
            }
          }
          if (changed) await saveItem({ ...parent, platforms });
        }
        navigate(stockHash(), false, true);
        toast.success("Sale undone — record removed", {
          duration: 10000,
          action: {
            label: "Undo",
            onClick: () => {
              void (async () => {
                await saveItem(snapshot);
                if (parentSnapshot) await saveItem(parentSnapshot);
              })();
            },
          },
        });
        return;
      }
      const platforms = { ...item.platforms };
      for (const pl of PLATFORM_NAMES) {
        const info = platforms[pl];
        if (info?.status === "Sold") {
          platforms[pl] = {
            ...info,
            status: info.url || info.listedDate ? "Listed" : "Draft",
            needsTakedown: undefined,
            staleSince: undefined,
          };
        } else if (info?.needsTakedown) {
          platforms[pl] = { ...info, needsTakedown: undefined };
        }
      }
      const ok = await saveItem({ ...item, platforms, soldPrice: 0, soldDate: "", status: "To photograph" });
      if (!ok) return;
      toast.success("Sale undone", {
        duration: 10000,
        action: { label: "Undo", onClick: () => void saveItem(snapshot) },
      });
    } finally {
      releaseBusy();
    }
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
    const used = photoUsed(photo);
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
    const usedCount = selected.filter((p) => photoUsed(p)).length;
    setConfirm({
      title: `Remove ${selected.length} photos from the library?`,
      description:
        usedCount > 0
          ? `${usedCount} of them are used on items — those items keep their copies. The rest cannot be undone.`
          : "This cannot be undone.",
      actionLabel: `Remove ${selected.length}`,
      action: () => {
        void (async () => {
          let removed = 0;
          for (const photo of selected) {
            if (await doDeleteLibraryPhoto(photo, photoUsed(photo), true)) removed += 1;
          }
          setLibrarySelect(null);
          toast.success(`${removed} photo${removed === 1 ? "" : "s"} removed from the library`);
        })();
      },
    });
  }

  async function doDeleteLibraryPhoto(photo: LibraryPhoto, used: boolean, quiet = false): Promise<boolean> {
    const supabase = getSupabase();
    if (supabase) {
      if (!used && photo.path) await deletePhotoFromSupabase(photo.path);
      const { error: err } = await supabase.from("library_photos").delete().eq("id", photo.id);
      if (err) {
        setError(`Could not delete library photo: ${err.message}`);
        return false;
      }
    }
    setLibrary((prev) => prev.filter((p) => p.id !== photo.id));
    if (!quiet) toast.success("Photo removed from the library");
    return true;
  }

  async function loadSamples() {
    if (!claimBusy("samples")) return;
    try {
      for (const sample of sampleItems()) {
        await saveItem(sample);
      }
    } finally {
      releaseBusy();
    }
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

  function openAdd(photoUrl?: string) {
    setAddId(newItemId());
    setAddTitle("");
    setAddPaid(0);
    setAddPhotos(photoUrl ? [photoUrl] : []);
    setError("");
    setAddOpen(true);
  }

  async function createAddItem() {
    if (!addTitle.trim()) return;
    if (!claimBusy("add-item")) return;
    try {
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
    } finally {
      releaseBusy();
    }
  }

  /* ---------- Routing (#9) ----------
   * Hash forms: #home · #stock?chip=listed&cat=…&platform=eBay&age=31-60&q=…&sort=…
   * #item/<id> · #photos?filter=unused · #shoot · #shoot/<batchId>/<stage>
   * Legacy #dashboard/#stock/#photos/#shoot still parse. A bad hash
   * falls back to Home — never a blank screen. Back/Forward work via
   * hashchange; scroll restores per hash where feasible. */
  const CHIP_IDS: Chip[] = ["all", "needs-photo", "needs-price", "to-list", "listed", "sold", "stale"];

  function stockHash(over: Partial<{ chip: Chip; cat: string; platform: string; age: string; q: string; sort: string }> = {}): string {
    const params = new URLSearchParams();
    const chipV = over.chip ?? chip;
    if (chipV !== "all") params.set("chip", chipV);
    const catV = over.cat ?? catFilter;
    if (catV !== "All") params.set("cat", catV);
    const platformV = over.platform ?? platformFilter;
    if (platformV !== "All") params.set("platform", platformV);
    const ageV = over.age ?? (ageFilter ? `${ageFilter.min}-${ageFilter.max === Infinity ? "" : ageFilter.max}` : "");
    if (ageV) params.set("age", ageV);
    const qV = over.q ?? search;
    if (qV.trim()) params.set("q", qV.trim());
    const sortV = over.sort ?? sort;
    if (sortV !== "newest") params.set("sort", sortV);
    const qs = params.toString();
    return `#stock${qs ? `?${qs}` : ""}`;
  }

  function applyHash(raw: string, restoreScroll = false) {
    const hash = raw.replace(/^#/, "");
    const [path, query = ""] = hash.split("?");
    const params = new URLSearchParams(query);
    const parts = path.split("/").filter(Boolean);
    const finish = () => {
      const y = restoreScroll ? scrollByHash.current.get(raw) : undefined;
      requestAnimationFrame(() => window.scrollTo({ top: y ?? 0 }));
    };
    if (parts.length === 0 || parts[0] === "home" || parts[0] === "dashboard") {
      setTab("dashboard");
      setSelectedId(null);
    } else if (parts[0] === "stock") {
      const chipParam = params.get("chip") as Chip | null;
      setChip(chipParam && CHIP_IDS.includes(chipParam) ? chipParam : "all");
      setCatFilter(params.get("cat") || "All");
      const platformParam = params.get("platform");
      setPlatformFilter(
        platformParam && (PLATFORM_NAMES as string[]).includes(platformParam)
          ? (platformParam as PlatformName)
          : "All",
      );
      const ageParam = params.get("age");
      const ageMatch = ageParam?.match(/^(\d+)-(\d*)$/);
      setAgeFilter(
        ageMatch
          ? {
              min: Number(ageMatch[1]),
              max: ageMatch[2] ? Number(ageMatch[2]) : Infinity,
              label: ageMatch[2] ? `${ageMatch[1]}–${ageMatch[2]} days` : `${ageMatch[1]}+ days`,
            }
          : null,
      );
      setSearch(params.get("q") || "");
      setSort(params.get("sort") || "newest");
      setTab("stock");
      setSelectedId(null);
    } else if (parts[0] === "item" && parts[1]) {
      setTab("stock");
      setSelectedId(decodeURIComponent(parts[1]));
    } else if (parts[0] === "photos") {
      const filter = params.get("filter");
      setLibraryFilter(filter === "unused" || filter === "used" ? filter : "all");
      setTab("photos");
      setSelectedId(null);
    } else if (parts[0] === "shoot") {
      const stageParam = parts[2] as ShootStageId | undefined;
      setShootRoute({
        batchId: parts[1] ? decodeURIComponent(parts[1]) : null,
        stage:
          stageParam && SHOOT_STAGES.some((st) => st.id === stageParam) ? stageParam : "upload",
      });
      setTab("shoot");
      setSelectedId(null);
    } else {
      // Unknown hash: Home, and fix the URL so Back stays sane.
      setTab("dashboard");
      setSelectedId(null);
      window.history.replaceState(null, "", "#home");
      currentHash.current = "#home";
    }
    finish();
  }

  function navigate(hash: string, replace = false, restoreScroll = false) {
    scrollByHash.current.set(currentHash.current || window.location.hash, window.scrollY);
    if (replace) window.history.replaceState(null, "", hash);
    else if (window.location.hash !== hash) window.history.pushState(null, "", hash);
    currentHash.current = hash;
    applyHash(hash, restoreScroll);
  }

  useEffect(() => {
    currentHash.current = window.location.hash || "#home";
    applyHash(window.location.hash);
    const onHashChange = () => {
      scrollByHash.current.set(currentHash.current, window.scrollY);
      currentHash.current = window.location.hash;
      applyHash(window.location.hash, true);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (loaded && !loadError && selectedId && !items.some((i) => i.id === selectedId)) {
      navigate("#home", true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, loadError, selectedId, items.length]);

  function jumpToChip(c: Chip) {
    navigate(stockHash({ chip: c, cat: "All", platform: "All", age: "", q: "" }));
  }

  /** Open an item's detail from anywhere. */
  function openItem(id: string) {
    const item = items.find((i) => i.id === id);
    setActivePlatform(item ? (listedPlatforms(item)[0] ?? soldPlatforms(item)[0] ?? "eBay") : "eBay");
    setFixLinkOpen(false);
    navigate(`#item/${encodeURIComponent(id)}`);
  }

  function handleTabChange(v: string | null) {
    if (!v) return;
    if (v === "dashboard") navigate("#home");
    else if (v === "stock") navigate(stockHash());
    else if (v === "photos") navigate(libraryFilter === "all" ? "#photos" : `#photos?filter=${libraryFilter}`);
    else if (v === "shoot")
      navigate(shootRoute.batchId ? `#shoot/${encodeURIComponent(shootRoute.batchId)}/${shootRoute.stage}` : "#shoot");
  }

  /** One tap from header/Home/Stock: create batch, land on Upload (#10). */
  function startNewShoot() {
    setPendingNewShoot(true);
    navigate("#shoot");
  }

  function openShootBatch(batchId: string, stage: ShootStageId) {
    navigate(`#shoot/${encodeURIComponent(batchId)}/${stage}`);
  }

  const reviewCount = homeShootItems.filter(
    (i) => !i.approved && (i.workStatus === "waiting-review" || i.workStatus === "needs-call"),
  ).length;
  const publishCount = homeShootItems.filter((i) => i.approved && i.workStatus !== "done").length;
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
      label: `Part sold — update the ${platform} listing`,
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
      onClick: () => {
        const first = homeShootItems.find(
          (i) => !i.approved && (i.workStatus === "waiting-review" || i.workStatus === "needs-call"),
        );
        if (first) openShootBatch(first.batchId, "review");
        else handleTabChange("shoot");
      },
    },
    publishCount > 0 && {
      id: "publish",
      label: "Ready to publish",
      hint: "Approved — post them, then mark listed",
      count: publishCount,
      icon: Tag,
      alert: true,
      pop: true,
      onClick: () => {
        const first = homeShootItems.find((i) => i.approved && i.workStatus !== "done");
        if (first) openShootBatch(first.batchId, "publish");
        else handleTabChange("shoot");
      },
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
      label: "Needs price",
      hint: "Can't list until priced",
      count: dashboard.unpriced,
      icon: TriangleAlert,
      alert: false,
      onClick: () => jumpToChip("needs-price"),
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
  const archivedFindRequests = findRequests.filter((r) => r.status === "closed" || r.status === "paid");
  const urgentCount = takedowns.length + staleListings.length;
  async function setFindRequestStatus(id: string, status: string) {
    const previous = findRequests.find((r) => r.id === id)?.status;
    setFindBusy(id);
    setFindRequests((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
    const supabase = getSupabase();
    if (supabase) {
      const { error: err } = await supabase.from("find_requests").update({ status }).eq("id", id);
      if (err) {
        // Roll back visibly — never lie about saved state (#22).
        if (previous) setFindRequests((prev) => prev.map((r) => (r.id === id ? { ...r, status: previous } : r)));
        toast.error(`Could not update the Find Request: ${err.message}`);
      }
    }
    setFindBusy(null);
  }
  const pipeline = [
    {
      label: "Needs photo",
      count: dashboard.needsPhoto,
      hint: "in stock, unshot",
      onClick: () => jumpToChip("needs-photo"),
    },
    {
      label: "Ready to list",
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
        needsPrice={dashboard.unpriced}
        urgentCount={loaded && !loadError ? urgentCount : 0}
        loaded={loaded && !loadError}
        toList={dashboard.toList}
        staleCount={dashboard.staleCount}
        totalSold={dashboard.totalSold}
        goalPct={progressPct}
      />
      <SidebarInset>
        <SiteHeader title={viewTitle} onAdd={() => openAdd()} onShoot={startNewShoot} />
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
      {!loaded && (
        <section className="mt-6 grid gap-6" aria-label="Loading">
          <Card className="gap-3">
            <CardHeader className="pb-0">
              <CardTitle>Needs you</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2 pt-0">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </CardContent>
          </Card>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 sm:gap-5">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-24 w-full rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-44 w-full rounded-xl" />
        </section>
      )}
      {loaded && loadError && (
        <Card className="mt-6 border-dashed">
          <CardContent className="grid justify-items-center gap-3 py-10 text-center">
            <TriangleAlert className="size-8 text-brand" />
            <h2 className="text-lg font-semibold">Couldn&apos;t load your stock</h2>
            <p className="max-w-md text-sm break-words text-muted-foreground">{loadError}</p>
            <Button onClick={() => void loadAll()}>Retry</Button>
          </CardContent>
        </Card>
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
              placeholder="Search stock…"
              aria-label="Search stock"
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
                      onClick={() => {
                        setSalePickerOpen(false);
                        setCardMenuFor(item);
                      }}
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
                      <span className="shrink-0 text-sm font-semibold tabular-nums">{item.askingPrice > 0 ? aud(item.askingPrice) : "No price"}</span>
                    </button>
                  ))}
                  {rows.length === 0 && (
                    <p className="px-2 py-3 text-sm text-muted-foreground">Nothing matches.</p>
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
              <span className="min-w-0 text-sm font-medium break-words">Something else — not in Stock</span>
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
          <form
            className="grid min-w-0 gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void recordPartialSale();
            }}
          >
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
            </div>
            <div className="grid min-w-0 gap-1.5">
              <Label htmlFor="partial-date">Sold date</Label>
              <Input
                id="partial-date"
                type="date"
                value={partialDate}
                onChange={(e) => setPartialDate(e.target.value)}
                className="min-w-0"
              />
            </div>
            <DialogFooter className="mx-0 mb-0">
              <Button
                type="submit"
                className="w-full whitespace-normal sm:w-auto"
                disabled={!partialWhat.trim() || partialAmount <= 0 || busy === "partial-sale"}
              >
                {busy === "partial-sale" ? "Recording…" : `Record ${partialAmount > 0 ? `${aud(partialAmount)} ` : ""}sale`}
              </Button>
            </DialogFooter>
          </form>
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
              <form
                className="grid min-w-0 gap-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  void confirmSold();
                }}
              >
                <PlatformChips
                  value={soldPlatform}
                  onChange={setSoldPlatform}
                  order={[
                    ...listedPlatforms(soldFor),
                    ...PLATFORM_NAMES.filter((p) => !listedPlatforms(soldFor).includes(p)),
                  ]}
                />
                <div className="grid min-w-0 gap-1.5">
                  <Label htmlFor="sold-price">Sold price</Label>
                  <MoneyInput id="sold-price" value={soldPriceInput} onChange={setSoldPriceInput} />
                </div>
                <div className="grid min-w-0 gap-1.5">
                  <Label htmlFor="sold-date">Sold date</Label>
                  <Input
                    id="sold-date"
                    type="date"
                    value={soldDateInput}
                    onChange={(e) => setSoldDateInput(e.target.value)}
                    className="min-w-0"
                  />
                </div>
                <DialogFooter className="mx-0 mb-0">
                  <Button
                    type="submit"
                    className="w-full whitespace-normal sm:w-auto"
                    disabled={soldPriceInput <= 0 || busy === "mark-sold"}
                  >
                    {busy === "mark-sold" ? "Saving…" : "Confirm sale"}
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Add item: title, paid, photo. Everything else is an event later. */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="w-full max-w-[calc(100%-1rem)] min-w-0 sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add item</DialogTitle>
          </DialogHeader>
          <form
            className="grid min-w-0 gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void createAddItem();
            }}
          >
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
            <DialogFooter className="mx-0 mb-0">
              <Button
                type="submit"
                className="w-full whitespace-normal sm:w-auto"
                disabled={!addTitle.trim() || busy === "add-item"}
              >
                {busy === "add-item" ? "Adding…" : "Add item"}
              </Button>
            </DialogFooter>
          </form>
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
              {isSold(cardMenuFor) && (
                <Button
                  variant="outline"
                  className="w-full justify-start whitespace-normal"
                  disabled={busy === "undo-sale"}
                  onClick={() => {
                    const item = cardMenuFor;
                    setCardMenuFor(null);
                    void undoSale(item);
                  }}
                >
                  Undo sale
                </Button>
              )}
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
              <form
                className="grid min-w-0 gap-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (priceEditFor) saveField(priceEditFor, { askingPrice: priceEditValue });
                  setPriceEditFor(null);
                }}
              >
                <div className="grid min-w-0 gap-1.5">
                  <Label htmlFor="price-edit">Asking price</Label>
                  <MoneyInput id="price-edit" autoFocus value={priceEditValue} onChange={setPriceEditValue} />
                </div>
                <DialogFooter className="mx-0 mb-0">
                  <Button type="submit" className="w-full whitespace-normal sm:w-auto">
                    Save price
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>

      {!loaded || loadError ? null : selected ? (
        <section className="mt-6">
          <Button variant="ghost" size="sm" onClick={() => navigate(stockHash(), false, true)} className="-ml-2">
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
                <InlineText
                  value={selected.eraBrand}
                  placeholder="Era / brand"
                  ariaLabel="era / brand"
                  onSave={(eraBrand) => saveField(selected, { eraBrand })}
                />
                <span aria-hidden>·</span>
                <Select
                  value={normaliseCondition(selected.condition)}
                  onValueChange={(v) => v && saveField(selected, { condition: v })}
                >
                  <SelectTrigger aria-label="Condition" className="min-h-11 w-auto min-w-0 border-none px-1.5 text-sm shadow-none">
                    <SelectValue placeholder="Condition" />
                  </SelectTrigger>
                  <SelectContent>
                    {CONDITIONS.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                    {normaliseCondition(selected.condition) &&
                      !(CONDITIONS as readonly string[]).includes(normaliseCondition(selected.condition)) && (
                        <SelectItem value={normaliseCondition(selected.condition)}>
                          {normaliseCondition(selected.condition)}
                        </SelectItem>
                      )}
                  </SelectContent>
                </Select>
                <span aria-hidden>·</span>
                <Select
                  value={selected.category}
                  onValueChange={(v) => v && saveField(selected, { category: v as Category })}
                >
                  <SelectTrigger aria-label="Category" className="min-h-11 w-auto min-w-0 border-none px-1.5 text-sm shadow-none">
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
              {takedowns.filter((t) => t.item.id === selected.id).map(({ platform }) => (
                <Badge key={`td-${platform}`} className="bg-brand text-brand-foreground">
                  Take down {platform}
                </Badge>
              ))}
              {staleListings.filter((t) => t.item.id === selected.id).map(({ platform }) => (
                <Badge key={`ps-${platform}`} className="bg-brand text-brand-foreground">
                  Part sold — update {platform} listing
                </Badge>
              ))}
            </div>
          </div>
          <div className="mt-4 flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1">
            {deriveItemStatus(selected) === "Sold" ? (
              <span className="text-3xl font-semibold tabular-nums">
                {selected.soldPrice > 0 ? aud(selected.soldPrice) : "No price"}
              </span>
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
                ? `sold${selected.soldDate ? ` ${fmtDate(selected.soldDate)}` : ""}`
                : selected.askingPrice > 0
                  ? `asking · paid ${selected.costUnknown ? "—" : aud(selected.cost)}${selected.costUnknown ? "" : ` · ${aud(selected.askingPrice - selected.cost)} potential profit`}`
                  : "no asking price yet"}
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
                        className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-medium text-brand hover:underline"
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
                      Part sold {fmtDate(since)} — update the {platform} listing.
                    </p>
                    {selected.platforms[platform].url && (
                      <a
                        href={selected.platforms[platform].url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-medium text-brand hover:underline"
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
                          className="absolute -top-2 -right-2 flex size-11 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/75"
                        >
                          <X className="size-4" />
                        </button>
                        {i > 0 && (
                          <button
                            type="button"
                            aria-label={`Make photo ${i + 1} the hero`}
                            onClick={() => {
                              const photos = [...selected.photos];
                              const [moved] = photos.splice(i, 1);
                              photos.unshift(moved);
                              saveField(selected, { photos });
                              setHeroIndex(0);
                            }}
                            className="absolute -bottom-2 left-1/2 flex min-h-11 -translate-x-1/2 items-center rounded-full bg-black/65 px-2.5 text-[11px] font-medium whitespace-nowrap text-white"
                          >
                            Make hero
                          </button>
                        )}
                      </span>
                    ))}
                    <span className="ml-1 text-xs text-muted-foreground tabular-nums">
                      {selected.photos.length} photo{selected.photos.length === 1 ? "" : "s"} · first is the hero
                    </span>
                    <a
                      href={selected.photos[Math.min(heroIndex, selected.photos.length - 1)]}
                      target="_blank"
                      rel="noreferrer"
                      className="ml-auto inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand hover:underline"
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
                  <div className="border-t pt-3 sm:col-span-2">
                    <Button
                      variant="ghost"
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                      onClick={() => handleDelete(selected.id, selected.title)}
                    >
                      <Trash2 /> Delete item
                    </Button>
                  </div>
                </div>
              </details>
            </div>

            {/* Sell panel — copy-paste checklist per platform. */}
            {deriveItemStatus(selected) === "Sold" ? (
              <Card className="min-w-0 gap-3 bg-muted/50">
                <CardHeader className="pb-0">
                  <CardTitle>Sold</CardTitle>
                </CardHeader>
                <CardContent className="grid min-w-0 gap-2 pt-0 text-sm">
                  <p className="min-w-0 break-words">
                    {selected.soldDate ? fmtDate(selected.soldDate) : "Date not recorded"}
                    {(() => {
                      const soldOn = PLATFORM_NAMES.filter((pl) => selected.platforms[pl].status === "Sold");
                      return soldOn.length > 0 ? ` · via ${soldOn.join(", ")}` : "";
                    })()}
                  </p>
                  <p className="min-w-0 break-words text-muted-foreground tabular-nums">
                    Paid {selected.costUnknown ? "—" : aud(selected.cost)} · Profit{" "}
                    {itemProfit(selected) === null ? "—" : aud(itemProfit(selected) as number)}
                  </p>
                  {soldPlatforms(selected).some((pl) => pl === "eBay" || pl === "Depop") && (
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
                  <Button
                    variant="outline"
                    className="mt-1 w-fit whitespace-normal"
                    disabled={busy === "undo-sale"}
                    onClick={() => void undoSale(selected)}
                  >
                    {busy === "undo-sale" ? "Undoing…" : "Undo sale"}
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <Card className="min-w-0 gap-4 lg:sticky lg:top-20">
                <CardHeader className="pb-0">
                  <CardTitle>Sell it</CardTitle>
                </CardHeader>
                <CardContent className="grid min-w-0 gap-4 pt-0">
                  <PlatformChips
                    value={activePlatform}
                    onChange={(pl) => {
                      setActivePlatform(pl);
                      setFixLinkOpen(false);
                    }}
                    status={Object.fromEntries(
                      PLATFORM_NAMES.map((pl) => [pl, selected.platforms[pl].status]),
                    )}
                  />
                  {(() => {
                    const pl = activePlatform;
                    const info = selected.platforms[pl];
                    // Reviewed Shoot copy wins; otherwise generated (#6).
                    const text = sanitizeStoredCopy(selected.copy?.[pl] || "", selected.priceNotes) || platformDescription(pl, selected);
                    const photoLimit = pl === "eBay" ? 24 : pl === "Marketplace" ? 10 : 4;
                    const firstN = selected.photos.slice(0, photoLimit);
                    return (
                      <div className="grid min-w-0 gap-4">
                        <div className="grid min-w-0 gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <p className="min-w-0 flex-1 truncate text-sm" title={selected.title}>
                              {selected.title}
                            </p>
                            <CopyButton label="Title" text={selected.title} className="shrink-0 whitespace-normal" />
                          </div>
                          <div className="flex min-w-0 items-center gap-2">
                            <p className="min-w-0 flex-1 text-sm tabular-nums">
                              {selected.askingPrice > 0 ? aud(selected.askingPrice) : "No price"}
                            </p>
                            <CopyButton
                              label="Price"
                              text={String(selected.askingPrice)}
                              disabled={selected.askingPrice <= 0}
                              className="shrink-0 whitespace-normal"
                            />
                          </div>
                          <pre className="max-w-full min-w-0 rounded-lg border bg-muted p-3 font-sans text-[13px] whitespace-pre-wrap break-words">
                            {text}
                          </pre>
                          <CopyButton
                            label={`Copy ${pl} description`}
                            text={text}
                            variant="default"
                            className="w-full whitespace-normal"
                          />
                          <p className="text-xs break-words text-muted-foreground tabular-nums">
                            Photos: {firstN.length} of {selected.photos.length} used · {pl} takes{" "}
                            {pl === "Depop" ? "4 in the app (8 on web), hero first" : `up to ${photoLimit}`}
                          </p>
                          {firstN.length > 0 && (
                            <>
                              <div className="flex flex-wrap gap-1.5" aria-label={`First ${firstN.length} photos for ${pl}`}>
                                {firstN.map((url, i) => (
                                  <a
                                    key={i}
                                    href={url}
                                    target="_blank"
                                    rel="noreferrer"
                                    aria-label={`Open photo ${i + 1} full size`}
                                    className="flex size-11 items-center justify-center overflow-hidden rounded-md bg-white ring-1 ring-foreground/10"
                                  >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src={url} alt="" loading="lazy" className="h-full w-full object-contain p-0.5" />
                                  </a>
                                ))}
                              </div>
                              <CopyButton
                                label={`Copy first ${firstN.length} photo links`}
                                text={firstN.join("\n")}
                                className="w-fit whitespace-normal"
                              />
                            </>
                          )}
                        </div>

                        <div className="grid min-w-0 gap-3 border-t pt-4">
                          {info.status === "Listed" ? (
                            <>
                              <p className="min-w-0 text-sm break-words">
                                Listed{info.listedDate ? ` ${fmtDate(info.listedDate)}` : ""} on {pl}
                              </p>
                              {info.url && (pl === "eBay" || pl === "Depop") && (
                                <p className="flex min-w-0 items-center gap-1.5 text-xs font-medium break-words text-emerald-600 dark:text-emerald-400">
                                  <Check className="size-3.5 shrink-0" /> Shows in the public shop
                                </p>
                              )}
                              {(!info.url || fixLinkOpen) && (
                                <form
                                  className="grid min-w-0 gap-2"
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    // Fixing a link never resets listedDate (#13).
                                    void updatePlatform(selected, pl, { url: urlDraft.trim() }).then((ok) => {
                                      if (ok) setFixLinkOpen(false);
                                    });
                                  }}
                                >
                                  {!info.url && (pl === "eBay" || pl === "Depop") && (
                                    <p className="text-xs break-words text-muted-foreground">
                                      Paste the listing link and it appears in the public shop.
                                    </p>
                                  )}
                                  <div className="flex min-w-0 gap-2">
                                    <Input
                                      value={urlDraft}
                                      onChange={(e) => setUrlDraft(e.target.value)}
                                      placeholder="Paste the live listing link"
                                      aria-label={`${pl} listing URL`}
                                      className="min-w-0 flex-1"
                                    />
                                    <Button
                                      type="submit"
                                      className="shrink-0 whitespace-normal"
                                      disabled={!isListingUrl(urlDraft)}
                                    >
                                      Save link
                                    </Button>
                                  </div>
                                </form>
                              )}
                              <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
                                {info.url && (
                                  <a
                                    href={info.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand hover:underline"
                                  >
                                    Open listing <ExternalLink className="size-3.5" />
                                  </a>
                                )}
                                {info.url && !fixLinkOpen && (
                                  <Button
                                    variant="ghost"
                                    className="whitespace-normal text-muted-foreground"
                                    onClick={() => {
                                      setUrlDraft(info.url);
                                      setFixLinkOpen(true);
                                    }}
                                  >
                                    Fix link
                                  </Button>
                                )}
                                <Button
                                  variant="ghost"
                                  className="whitespace-normal text-muted-foreground"
                                  onClick={() => {
                                    const snapshot = selected;
                                    void updatePlatform(selected, pl, {
                                      status: "Draft",
                                      listedDate: "",
                                      needsTakedown: undefined,
                                      staleSince: undefined,
                                    }).then((ok) => {
                                      if (ok)
                                        toast.success(`${pl} listing ended`, {
                                          duration: 10000,
                                          action: { label: "Undo", onClick: () => void saveItem(snapshot) },
                                        });
                                    });
                                  }}
                                >
                                  End listing
                                </Button>
                              </div>
                            </>
                          ) : info.status === "Sold" ? (
                            <p className="min-w-0 text-sm break-words">
                              Sold{selected.soldDate ? ` ${fmtDate(selected.soldDate)}` : ""} on {pl}
                            </p>
                          ) : (
                            <form
                              className="grid min-w-0 gap-3"
                              onSubmit={(e) => {
                                e.preventDefault();
                                if (!claimBusy("mark-listed")) return;
                                void updatePlatform(selected, pl, {
                                  status: "Listed",
                                  listedDate: todayLocal(),
                                  url: urlDraft.trim(),
                                  needsTakedown: undefined,
                                  staleSince: undefined,
                                }).finally(releaseBusy);
                              }}
                            >
                              <p className="min-w-0 text-sm break-words text-muted-foreground">
                                Not listed on {pl}
                              </p>
                              <div className="grid min-w-0 gap-1.5">
                                <Label htmlFor="listing-url">
                                  Listing URL{pl === "Marketplace" ? " (optional)" : ""}
                                </Label>
                                <Input
                                  id="listing-url"
                                  value={urlDraft}
                                  onChange={(e) => setUrlDraft(e.target.value)}
                                  placeholder="Paste the live listing link"
                                  className="min-w-0"
                                />
                                {listedNeedsUrl(pl, info.status, urlDraft) && (
                                  <p className="text-xs break-words text-muted-foreground">
                                    Paste the listing link to mark it Listed — it&apos;s what puts the item in the public shop.
                                  </p>
                                )}
                              </div>
                              <Button
                                type="submit"
                                className="w-full whitespace-normal"
                                disabled={listedNeedsUrl(pl, info.status, urlDraft) || busy === "mark-listed"}
                              >
                                {busy === "mark-listed" ? "Saving…" : `Mark listed on ${pl}`}
                              </Button>
                            </form>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </CardContent>
              </Card>
            )}
          </div>

          <div className="sticky bottom-20 z-10 mt-8 flex flex-wrap items-center gap-2 border-t bg-background/95 py-3 backdrop-blur lg:bottom-0">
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
            {isSold(selected) && (
              <Button
                variant="outline"
                className="whitespace-normal"
                disabled={busy === "undo-sale"}
                onClick={() => void undoSale(selected)}
              >
                Undo sale
              </Button>
            )}
          </div>
          <div aria-hidden className="h-6" />
        </section>
      ) : tab === "dashboard" ? (
        <section className="mt-6 grid gap-6">
          {/* Needs you — exceptions first. Only rows with something to do. */}
          <Card className="gap-3">
            <CardHeader className="pb-0">
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <CardTitle>Needs you</CardTitle>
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
                <div className="grid justify-items-start gap-3">
                  <p className="text-sm text-muted-foreground">Nothing waiting on you.</p>
                  <Button onClick={startNewShoot}>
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

          {(openFindRequests.length > 0 || archivedFindRequests.length > 0) && (
            <Card id="find-requests" className="scroll-mt-24">
              <CardHeader>
                <CardTitle>Find Requests</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 pt-0">
                {openFindRequests.map((r) => (
                  <div key={r.id} className="grid min-w-0 gap-1 border-b pb-4 last:border-b-0 last:pb-0">
                    <div className="flex min-w-0 flex-wrap items-baseline gap-x-3">
                      <span className="min-w-0 flex-1 text-sm font-semibold break-words">{r.looking_for}</span>
                      {r.max_price !== null && (
                        <span className="shrink-0 text-sm font-semibold tabular-nums">up to ${Number(r.max_price).toLocaleString("en-AU", { maximumFractionDigits: 0 })}</span>
                      )}
                    </div>
                    <p className="min-w-0 text-sm break-words text-muted-foreground">
                      {r.name} ·{" "}
                      <a className="underline-offset-2 hover:underline" href={`mailto:${r.email}`}>{r.email}</a>
                      {r.phone ? (
                        <>
                          {" · "}
                          <a className="underline-offset-2 hover:underline" href={`tel:${r.phone.replace(/[^+0-9]/g, "")}`}>
                            {r.phone}
                          </a>
                        </>
                      ) : null}
                    </p>
                    <p className="min-w-0 text-sm break-words text-muted-foreground">
                      {[r.category, r.condition ? `${r.condition} condition` : "", new Date(r.created_at).toLocaleDateString("en-AU", { day: "numeric", month: "short" })]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    {r.details && <p className="min-w-0 text-sm break-words text-muted-foreground">{r.details}</p>}
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      {r.status === "awaiting-payment" ? (
                        <>
                          <Badge className="bg-brand text-brand-foreground">Found — awaiting payment</Badge>
                          <Button size="sm" variant="outline" disabled={findBusy === r.id} onClick={() => void setFindRequestStatus(r.id, "paid")}>
                            Paid
                          </Button>
                          <Button size="sm" variant="ghost" disabled={findBusy === r.id} onClick={() => void setFindRequestStatus(r.id, "open")}>
                            Back to open
                          </Button>
                        </>
                      ) : (
                        <Button size="sm" variant="outline" disabled={findBusy === r.id} onClick={() => void setFindRequestStatus(r.id, "awaiting-payment")}>
                          Found it
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" disabled={findBusy === r.id} onClick={() => void setFindRequestStatus(r.id, "closed")}>
                        Close
                      </Button>
                    </div>
                  </div>
                ))}
                {archivedFindRequests.length > 0 && (
                  <details className="min-w-0">
                    <summary className="flex min-h-11 cursor-pointer list-none items-center text-sm font-medium text-muted-foreground [&::-webkit-details-marker]:hidden">
                      Closed &amp; paid ({archivedFindRequests.length})
                    </summary>
                    <div className="grid gap-3 pt-2">
                      {archivedFindRequests.map((r) => (
                        <div key={r.id} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                          <span className="min-w-0 flex-1 break-words">
                            {r.looking_for}
                            <span className="text-muted-foreground"> · {r.name} · {r.status}</span>
                          </span>
                          <Button size="sm" variant="ghost" disabled={findBusy === r.id} onClick={() => void setFindRequestStatus(r.id, "open")}>
                            Reopen
                          </Button>
                        </div>
                      ))}
                    </div>
                  </details>
                )}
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
              <p className="text-xs tracking-wide text-muted-foreground uppercase">
                Sold towards the $50,000 goal
              </p>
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
              <div className="grid grid-cols-1 gap-4 border-t pt-4 min-[420px]:grid-cols-3">
                <button type="button" onClick={() => jumpToChip("listed")} className="group text-left">
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">On the shelf <ArrowRight className="size-3 opacity-0 transition-opacity group-hover:opacity-100" /></p>
                  <p className="mt-0.5 font-semibold tabular-nums">
                    {GOAL - dashboard.totalSold > 0
                      ? `${Math.min(999, Math.round((dashboard.totalListedValue / (GOAL - dashboard.totalSold)) * 100))}%`
                      : "—"}
                    <span className="font-normal text-muted-foreground"> of what&apos;s left to sell</span>
                  </p>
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
              </CardHeader>
              <CardContent className="pt-0">
                {dashboard.catPerf.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Fills in as stock and sales land.</p>
                ) : (
                  <div className="grid gap-4">
                    {dashboard.catPerf.map((c) => {
                      const max = Math.max(1, ...dashboard.catPerf.map((x) => x.soldAmt));
                      return (
                        <button
                          key={c.category}
                          type="button"
                          className="grid min-w-0 gap-1 text-left"
                          onClick={() => navigate(stockHash({ chip: "all", cat: c.category, platform: "All", age: "", q: "" }))}
                          aria-label={`View ${c.category} in Stock`}
                        >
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
                        </button>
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
                        <button
                          key={pl.platform}
                          type="button"
                          className="grid min-w-0 gap-1 text-left"
                          disabled={pl.platform === "No platform recorded"}
                          onClick={() =>
                            navigate(
                              stockHash({
                                chip: pl.listedCount > 0 ? "listed" : "sold",
                                cat: "All",
                                platform: pl.platform,
                                age: "",
                                q: "",
                              }),
                            )
                          }
                          aria-label={`View ${pl.platform} items in Stock`}
                        >
                          <div className="flex min-w-0 items-baseline gap-3">
                            <span className="min-w-0 flex-1 truncate text-sm font-medium">{pl.platform}</span>
                            <span className="shrink-0 text-sm font-semibold tabular-nums">{aud(pl.profitAmt)} profit</span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-foreground/10">
                            <div className="h-full rounded-full bg-foreground" style={{ width: `${Math.max(2, (pl.soldAmt / max) * 100)}%` }} />
                          </div>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {aud(pl.soldAmt)} sold · {pl.count} sale{pl.count === 1 ? "" : "s"} · {pl.listedCount} listed
                          </span>
                        </button>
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
                          onClick={() =>
                            navigate(
                              stockHash({
                                chip: "listed",
                                cat: "All",
                                platform: "All",
                                age: `${b.min}-${b.max === Infinity ? "" : b.max}`,
                                q: "",
                              }),
                            )
                          }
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
                          <span className="text-xs text-muted-foreground tabular-nums">{b.count} item{b.count === 1 ? "" : "s"}</span>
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
                  <Button onClick={startNewShoot}>
                    <Camera /> New shoot
                  </Button>
                  <Button variant="outline" disabled={busy === "samples"} onClick={loadSamples}>
                    {busy === "samples" ? "Loading…" : "Load 2 sample items"}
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
            uploading={uploadingLibrary}
            onFiles={handleLibraryFiles}
          />
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {(
              [
                ["all", `All (${library.length})`],
                ["unused", shootSnapshotLoaded ? `Not used yet (${unusedLibraryCount})` : "Not used yet"],
                ["used", shootSnapshotLoaded ? `Used (${library.length - unusedLibraryCount})` : "Used"],
              ] as const
            ).map(([id, label]) => (
              <Button
                key={id}
                variant={libraryFilter === id ? "default" : "outline"}
                size="sm"
                className="rounded-full whitespace-normal"
                aria-pressed={libraryFilter === id}
                onClick={() => navigate(id === "all" ? "#photos" : `#photos?filter=${id}`)}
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
              <CardContent className="grid justify-items-center gap-3 py-10 text-center">
                <p className="text-sm text-muted-foreground">No photos in the library yet.</p>
                <Button onClick={startNewShoot}>
                  <Camera /> New shoot
                </Button>
              </CardContent>
            </Card>
          )}
          {(() => {
            const shown = library.filter((photo) =>
              libraryFilter === "all" ? true : libraryFilter === "used" ? photoUsed(photo) : !photoUsed(photo),
            );
            if (library.length > 0 && shown.length === 0) {
              return (
                <Card className="mt-4 border-dashed">
                  <CardContent className="grid justify-items-center gap-3 py-10 text-center">
                    <p className="text-sm text-muted-foreground">
                      {libraryFilter === "unused" ? "Every photo is used." : "No used photos yet."}
                    </p>
                    <Button variant="outline" onClick={() => navigate("#photos")}>
                      Show all photos
                    </Button>
                  </CardContent>
                </Card>
              );
            }
            return (
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
                {shown.map((photo) => {
                  const owner = items.find((i) => i.photos.includes(photo.url));
                  const shootOwner = homeShootItems.find((i) => i.photoIds.includes(photo.id));
                  const batchOwner = homeBatches.find((b) => b.photoIds.includes(photo.id));
                  const usedLabel = owner
                    ? owner.title
                    : shootOwner
                      ? shootOwner.title || "In a shoot batch"
                      : batchOwner
                        ? batchOwner.name
                        : "Not used yet";
                  const selectedPhoto = librarySelect?.has(photo.id);
                  return (
                    <div
                      key={photo.id}
                      className={`grid min-w-0 overflow-hidden rounded-lg border bg-muted ${selectedPhoto ? "ring-2 ring-brand" : ""}`}
                    >
                      <button
                        type="button"
                        aria-label={librarySelect ? `${selectedPhoto ? "Deselect" : "Select"} photo` : "View photo full size"}
                        aria-pressed={librarySelect ? Boolean(selectedPhoto) : undefined}
                        className="relative block aspect-square w-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        onClick={() => {
                          if (librarySelect) {
                            setLibrarySelect((prev) => {
                              const next = new Set(prev);
                              if (next.has(photo.id)) next.delete(photo.id);
                              else next.add(photo.id);
                              return next;
                            });
                          } else {
                            window.open(photo.url, "_blank", "noreferrer");
                          }
                        }}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={photo.url} alt="Library photo" loading="lazy" className="absolute inset-0 h-full w-full bg-white object-cover" />
                        {librarySelect && (
                          <span
                            className={`absolute top-1 left-1 flex size-7 items-center justify-center rounded-full text-xs font-bold ${selectedPhoto ? "bg-brand text-brand-foreground" : "bg-black/45 text-white"}`}
                          >
                            {selectedPhoto ? <Check className="size-4" /> : ""}
                          </span>
                        )}
                      </button>
                      <div className="flex min-w-0 items-center gap-1 bg-background py-1 pr-1 pl-2">
                        {owner ? (
                          <button
                            type="button"
                            onClick={() => openItem(owner.id)}
                            title={owner.title}
                            className="min-h-11 min-w-0 flex-1 truncate text-left text-xs font-medium hover:underline"
                          >
                            {usedLabel}
                          </button>
                        ) : (
                          <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground" title={usedLabel}>
                            {usedLabel}
                          </span>
                        )}
                        {!librarySelect && (
                          <Button
                            variant="ghost"
                            className="size-11 shrink-0"
                            aria-label="Photo actions — attach to an item, start an item, or remove"
                            onClick={() => {
                              setAttachSearch("");
                              setAttachPhoto(photo);
                            }}
                          >
                            <MoreHorizontal className="size-5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}

          {/* Attach / start-item / remove — the library is not a dead end (#15). */}
          <Dialog open={attachPhoto !== null} onOpenChange={(open) => !open && setAttachPhoto(null)}>
            <DialogContent className="w-full max-w-[calc(100%-1rem)] min-w-0 sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Photo</DialogTitle>
              </DialogHeader>
              {attachPhoto && (
                <div className="grid min-w-0 gap-3">
                  <span className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl bg-muted ring-1 ring-foreground/10">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={attachPhoto.url} alt="Library photo" className="h-full w-full bg-white object-contain p-2" />
                  </span>
                  <Button
                    className="w-full justify-start whitespace-normal"
                    onClick={() => {
                      const url = attachPhoto.url;
                      setAttachPhoto(null);
                      openAdd(url);
                    }}
                  >
                    <Plus /> New item from this photo
                  </Button>
                  <div className="grid min-w-0 gap-1.5">
                    <Label htmlFor="attach-search">Attach to an item</Label>
                    <Input
                      id="attach-search"
                      value={attachSearch}
                      onChange={(e) => setAttachSearch(e.target.value)}
                      placeholder="Search stock…"
                      className="min-w-0"
                    />
                  </div>
                  <div className="grid max-h-[36dvh] min-w-0 gap-1 overflow-y-auto">
                    {items
                      .filter((i) => !isSold(i))
                      .filter((i) => !attachSearch.trim() || i.title.toLowerCase().includes(attachSearch.trim().toLowerCase()))
                      .slice(0, 30)
                      .map((item) => {
                        const already = item.photos.includes(attachPhoto.url);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            disabled={already}
                            className="flex min-h-11 min-w-0 items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-muted/60 disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                            onClick={() => {
                              const url = attachPhoto.url;
                              void saveItem({ ...item, photos: [...item.photos, url] }).then((ok) => {
                                if (!ok) return;
                                setAttachPhoto(null);
                                toast.success(`Attached to “${item.title}”`, {
                                  action: { label: "Open item", onClick: () => openItem(item.id) },
                                });
                              });
                            }}
                          >
                            <span className="min-w-0 flex-1 truncate text-sm font-medium">{item.title}</span>
                            <span className="shrink-0 text-xs text-muted-foreground">
                              {already ? "Already attached" : `${item.photos.length} photo${item.photos.length === 1 ? "" : "s"}`}
                            </span>
                          </button>
                        );
                      })}
                  </div>
                  <Button
                    variant="ghost"
                    className="w-full justify-start whitespace-normal text-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => {
                      const photo = attachPhoto;
                      setAttachPhoto(null);
                      deleteLibraryPhoto(photo);
                    }}
                  >
                    <Trash2 /> Remove from library
                  </Button>
                </div>
              )}
            </DialogContent>
          </Dialog>
        </section>
      ) : tab === "shoot" ? (
        <ShootFlow
          items={items}
          library={library}
          onLibraryChange={addLibraryPhotos}
          saveItem={saveItem}
          routeBatchId={shootRoute.batchId}
          routeStage={shootRoute.stage}
          onRoute={(batchId, stage, replace) =>
            navigate(batchId ? `#shoot/${encodeURIComponent(batchId)}/${stage}` : "#shoot", replace)
          }
          pendingNewShoot={pendingNewShoot}
          onPendingNewShootConsumed={() => setPendingNewShoot(false)}
        />
      ) : (
        <section className="mt-6">
          <div className="flex min-w-0 gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onBlur={() => navigate(stockHash({ q: search }), true)}
                placeholder="Search your stock…"
                aria-label="Search stock"
                className="pr-12 pl-9"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear search"
                  className="absolute top-1/2 right-0 flex size-11 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    setSearch("");
                    navigate(stockHash({ q: "" }), true);
                  }}
                >
                  <X className="size-4" />
                </button>
              )}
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
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {CHIPS.map((c) => (
              <Button
                key={c.id}
                variant={chip === c.id ? "default" : "outline"}
                size="sm"
                className="shrink-0 rounded-full whitespace-normal"
                aria-pressed={chip === c.id}
                onClick={() => navigate(stockHash({ chip: c.id, age: c.id === "listed" ? undefined : "" }))}
              >
                {c.label}
                {c.id === "needs-photo" && dashboard.needsPhoto > 0 ? ` (${dashboard.needsPhoto})` : ""}
                {c.id === "needs-price" && dashboard.unpriced > 0 ? ` (${dashboard.unpriced})` : ""}
                {c.id === "to-list" && dashboard.toList > 0 ? ` (${dashboard.toList})` : ""}
                {c.id === "stale" && dashboard.staleCount > 0 ? ` (${dashboard.staleCount})` : ""}
                {c.id === "listed" && listedItemsCount > 0 ? ` (${listedItemsCount})` : ""}
                {c.id === "sold" && dashboard.soldCount > 0 ? ` (${dashboard.soldCount})` : ""}
              </Button>
            ))}
            <span className="flex flex-wrap items-center gap-2">
              <Label htmlFor="cat-filter" className="text-muted-foreground">
                Category
              </Label>
              <Select
                value={catFilter}
                onValueChange={(v) => v && navigate(stockHash({ cat: v }))}
              >
                <SelectTrigger id="cat-filter" className="min-h-11 w-[160px] min-w-0">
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
              <Select value={sort} onValueChange={(v) => v && navigate(stockHash({ sort: v }))}>
                <SelectTrigger id="sort-select" className="min-h-11 w-[180px] min-w-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">Newest first</SelectItem>
                  <SelectItem value="oldest-listed">Oldest listed first</SelectItem>
                  <SelectItem value="highest-profit">Highest profit first</SelectItem>
                  <SelectItem value="price-high">Price: high to low</SelectItem>
                  <SelectItem value="price-low">Price: low to high</SelectItem>
                  <SelectItem value="title">Title A–Z</SelectItem>
                </SelectContent>
              </Select>
            </span>
            <span className="ml-auto text-sm text-muted-foreground tabular-nums">
              {visible.length} item{visible.length === 1 ? "" : "s"}
            </span>
          </div>
          {(platformFilter !== "All" || ageFilter) && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {platformFilter !== "All" && (
                <Button
                  variant="secondary"
                  size="sm"
                  className="rounded-full whitespace-normal"
                  onClick={() => navigate(stockHash({ platform: "All" }))}
                  aria-label={`Clear ${platformFilter} filter`}
                >
                  {platformFilter} <X className="size-3.5" />
                </Button>
              )}
              {ageFilter && (
                <Button
                  variant="secondary"
                  size="sm"
                  className="rounded-full whitespace-normal"
                  onClick={() => navigate(stockHash({ age: "" }))}
                  aria-label="Clear ageing filter"
                >
                  Listed {ageFilter.label} <X className="size-3.5" />
                </Button>
              )}
            </div>
          )}

          {items.length === 0 && (
            <Card className="mt-6 border-dashed">
              <CardContent className="grid justify-items-center gap-3 py-10 text-center">
                <h2 className="text-lg font-semibold">Your inventory is empty</h2>
                <p className="text-sm text-muted-foreground">
                  Add your first item, or load the two sample finds so you can see the layout.
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <Button onClick={() => openAdd()}>
                    <Plus /> Add first item
                  </Button>
                  <Button variant="outline" disabled={busy === "samples"} onClick={loadSamples}>
                    {busy === "samples" ? "Loading…" : "Load 2 sample items"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
          {visible.length === 0 && items.length > 0 && (
            <Card className="mt-6 border-dashed">
              <CardContent className="grid justify-items-center gap-3 py-10 text-center text-sm text-muted-foreground">
                <p>No items match those filters.</p>
                <Button variant="outline" size="sm" onClick={() => navigate("#stock")}>
                  Clear search &amp; filters
                </Button>
              </CardContent>
            </Card>
          )}
          <div className="mt-6 grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
            {visible.map((item) => {
              const stale = isStale(item);
              const listedDays = daysListed(item);
              const itemTakedowns = PLATFORM_NAMES.filter((pl) => item.platforms[pl]?.needsTakedown);
              const itemPartSold = PLATFORM_NAMES.filter((pl) => item.platforms[pl]?.staleSince);
              const price = isSold(item) ? item.soldPrice : item.askingPrice;
              return (
                <Card key={item.id} className="flex min-w-0 flex-col overflow-hidden p-0 transition-shadow hover:shadow-md">
                  <div className="relative flex aspect-[4/3] w-full items-center justify-center bg-muted">
                    <button
                      type="button"
                      aria-label={`Open ${item.title}`}
                      onClick={() => openItem(item.id)}
                      className="absolute inset-0 flex items-center justify-center focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      {item.photos.length > 0 ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.photos[0]}
                          alt=""
                          loading="lazy"
                          className="h-full w-full bg-white object-contain p-2"
                        />
                      ) : (
                        <Camera className="size-8 text-muted-foreground/50" aria-hidden />
                      )}
                    </button>
                    <Button
                      variant="ghost"
                      aria-label={`Actions for ${item.title}`}
                      title="Actions"
                      className="absolute top-1 right-1 z-10 size-11 rounded-full bg-black/60 text-white hover:bg-black/80 hover:text-white"
                      onClick={() => setCardMenuFor(item)}
                    >
                      <MoreHorizontal className="size-5" />
                    </Button>
                  </div>
                  <CardContent className="flex min-w-0 flex-1 flex-col gap-1.5 px-4 pt-4 pb-4">
                    <button
                      type="button"
                      onClick={() => openItem(item.id)}
                      className="min-w-0 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      <h3 className="line-clamp-2 min-h-10 leading-snug font-semibold break-words">{item.title}</h3>
                    </button>
                    <p className="min-h-5 text-sm">
                      <span className="font-semibold tabular-nums">
                        {price > 0 ? aud(price) : "No price"}
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        {item.cost > 0 && !item.costUnknown ? ` · paid ${aud(item.cost)}` : ""}
                        {listedDays !== null && deriveItemStatus(item) === "Listed" ? ` · ${listedDays}d listed` : ""}
                      </span>
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      {PLATFORM_NAMES.map((platform) => {
                        const status = item.platforms[platform]?.status;
                        const flag = item.platforms[platform]?.needsTakedown
                          ? " — take down, sold elsewhere"
                          : item.platforms[platform]?.staleSince
                            ? " — part sold, update listing"
                            : "";
                        return (
                          <span
                            key={platform}
                            className="flex items-center gap-1"
                            role="img"
                            aria-label={`${platform}: ${status ?? "Not listed"}${flag}`}
                            title={`${platform}: ${status ?? "Not listed"}${flag}`}
                          >
                            <span
                              aria-hidden
                              className={cn(
                                "size-2 rounded-full",
                                flag
                                  ? "bg-brand"
                                  : status === "Sold"
                                    ? "bg-brand"
                                    : status === "Listed"
                                      ? "bg-emerald-500"
                                      : "bg-muted-foreground/30",
                              )}
                            />
                            {platform}
                          </span>
                        );
                      })}
                    </div>
                    <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
                      <Badge variant={isSold(item) ? "default" : "secondary"}>{stageLabel(item)}</Badge>
                      {item.isSample && <Badge variant="outline">Sample</Badge>}
                      {stale && (
                        <Badge className="bg-amber-100 text-amber-900 hover:bg-amber-100 dark:bg-amber-950 dark:text-amber-200 dark:hover:bg-amber-950">
                          Stale {listedDays}d
                        </Badge>
                      )}
                      {itemTakedowns.map((platform) => (
                        <Badge key={`td-${platform}`} className="bg-brand text-brand-foreground">
                          Take down {platform}
                        </Badge>
                      ))}
                      {itemPartSold.map((platform) => (
                        <Badge key={`ps-${platform}`} className="bg-brand text-brand-foreground">
                          Part sold — update {platform} listing
                        </Badge>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      <footer className="mt-12 flex flex-wrap items-center gap-x-4 gap-y-2 border-t pt-5 pb-28 text-[13px] text-muted-foreground lg:pb-8">
        <p>Nice Find · Workbench</p>
        <span className="ml-auto flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="inline-flex min-h-11 items-center font-medium hover:text-foreground hover:underline"
            onClick={() => handleTabChange("photos")}
          >
            Photo library
          </button>
          <ThemeToggle />
          <a
            href="/api/logout"
            className="inline-flex min-h-11 items-center font-medium text-brand underline-offset-4 hover:underline"
          >
            Lock app
          </a>
        </span>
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
          urgentCount={loaded && !loadError ? urgentCount : 0}
        />
      </SidebarInset>
    </SidebarProvider>
  );
}
