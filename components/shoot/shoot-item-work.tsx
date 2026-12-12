"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  ArrowRight,
  BadgeCheck,
  Check,
  ChevronLeft,
  ClipboardCopy,
  Flag,
  Info,
  Merge,
  Move,
  Plus,
  RotateCw,
  Scissors,
  Sparkles,
  Trash2,
  TriangleAlert,
  Wand2,
} from "lucide-react";
import { cn } from "@/lib/utils";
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
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { uploadPhotoToSupabase } from "@/lib/supabase";
import { CATEGORIES, aud, emptyItem, newItemId, type Item, type LibraryPhoto } from "@/lib/types";
import { FEE_PRESETS, compStats } from "@/lib/pricing";
import {
  ITEM_WORK_LABEL,
  MARKETPLACE_PICKUP,
  applyAiDraft,
  copyText,
  generateAllCopy,
  isReady,
  needsGroupingCall,
  parseAiDrafts,
  priceSummary,
  platformNetsFor,
  readiness,
  slugify,
  type ShootBatch,
  type ShootItem,
  type ShootPlatform,
  type ShootStageId,
} from "@/lib/shoot";
import { applyCleanup, NEAR_WHITE_PRESET, ORIGINAL_PRESET, WHITE_PRESET, type CleanupOptions } from "@/lib/shoot-photos";

interface ShootItemWorkProps {
  batch: ShootBatch;
  items: ShootItem[];
  library: LibraryPhoto[];
  photoById: Map<string, LibraryPhoto>;
  stage: "identify" | "price" | "review";
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onUpdate: (id: string, patch: Partial<ShootItem>) => void;
  onStage: (s: ShootStageId) => void;
  saveItem: (item: Item) => Promise<boolean>;
  onBatchUpdate: (patch: Partial<ShootBatch>) => void;
  onLog: (text: string, actor: "you" | "nice-agent" | "system") => void;
  /** Split / merge live here too — bundling is the FIRST review step. */
  onSplit: (item: ShootItem, atIndex: number) => void;
  onMerge: (item: ShootItem, targetId: string) => void;
  onMovePhoto: (item: ShootItem, photoId: string, targetId: string) => void;
}

const CONDITIONS = ["New", "Like new", "Very good", "Good", "Acceptable", "For parts"];
const PLATFORM_TABS: ShootPlatform[] = ["eBay", "Marketplace", "Depop", "Vinted"];

function confidenceBadge(conf: number | null) {
  if (conf === null) return <Badge variant="outline">No AI suggestion yet</Badge>;
  if (conf >= 75) return <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">High confidence {conf}%</Badge>;
  if (conf >= 50) return <Badge className="bg-amber-100 text-amber-900 hover:bg-amber-100 dark:bg-amber-950 dark:text-amber-200">Medium confidence {conf}%</Badge>;
  return <Badge variant="destructive">Low confidence {conf}%</Badge>;
}

export function ShootItemWork(props: ShootItemWorkProps) {
  const { batch, items, photoById, stage, selectedId, onSelect, onUpdate, onStage, saveItem, onBatchUpdate, onLog, onSplit, onMerge, onMovePhoto } = props;
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState("");
  const [importError, setImportError] = useState("");
  const [showSummary, setShowSummary] = useState(false);
  const [priceSheetId, setPriceSheetId] = useState<string | null>(null);
  const [reviewPlatform, setReviewPlatform] = useState<ShootPlatform>("eBay");
  const [cleaning, setCleaning] = useState(false);
  const [showAfter, setShowAfter] = useState(true);
  const [cleanupRotate, setCleanupRotate] = useState(0);
  const [heroIdx, setHeroIdx] = useState(0);
  useEffect(() => { setHeroIdx(0); }, [selectedId]);
  // Triage keys: A approves, S skips (J/K move, handled by the parent).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (!selected) return;
      if (e.key.toLowerCase() === "a" && isReady(selected) && !selected.approved) void approveItem(selected);
      if (e.key.toLowerCase() === "s") {
        const next = items.find((i) => !i.approved && i.id !== selected.id);
        if (next) onSelect(next.id);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const selected = items.find((i) => i.id === selectedId) || items[0] || null;
  const selectedIdx = selected ? items.findIndex((i) => i.id === selected.id) : -1;
  const handedOver = batch.status === "queued" || batch.status === "in-progress";

  useEffect(() => {
    if (!selectedId && items.length > 0) onSelect(items[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items.length]);

  function editField(item: ShootItem, field: keyof ShootItem, value: unknown) {
    const humanEdited = Array.from(new Set([...item.ai.humanEdited, String(field)]));
    onUpdate(item.id, {
      [field]: value,
      ai: { ...item.ai, humanEdited, source: "human" },
    } as Partial<ShootItem>);
  }

  function pickAlternative(item: ShootItem, altIndex: number) {
    const alt = item.ai.alternatives[altIndex];
    if (!alt) return;
    onUpdate(item.id, {
      title: alt.label,
      ai: { ...item.ai, title: alt.label, source: "ai" },
    });
    toast.success("Alternative picked — price will need a re-check");
  }

  /* ---------- AI drafts import (the Muse loop) ---------- */

  function copySummaryForMuse() {
    const lines = [
      `Nice Find shoot batch: ${batch.name} (${batch.shootDate})`,
      `Items: ${items.length}. For each item, identify it from the photos, then return one JSON object per item with: shootItemId, title, category, eraBrand, condition, confidence (0-100), unsureAbout, alternatives [{label, note, confidence}], masterDescription, price, lowestAccept, comps [{label, price, source, condition, dateSold}].`,
      ``,
      ...items.flatMap((it, i) => [
        `Item ${i + 1} — shootItemId: ${it.id}`,
        ...it.photoIds.map((pid, pi) => `  Photo ${pi + 1}: ${photoById.get(pid)?.url ?? "(missing)"}`),
      ]),
    ];
    void copyText(lines.join("\n")).then((ok) => {
      if (ok) {
        setShowSummary(true);
        toast.success("Batch summary copied — paste it to Nice Agent in chat");
      } else toast.error("Could not copy — select the text manually");
    });
  }

  function importDrafts() {
    const { drafts, error } = parseAiDrafts(importText);
    if (error) {
      setImportError(error);
      return;
    }
    let applied = 0;
    const nextItems = items.map((it) => {
      const d = drafts.find((x) => x.shootItemId === it.id);
      if (!d) return it;
      applied += 1;
      return applyAiDraft(it, d);
    });
    nextItems.forEach((it) => onUpdate(it.id, it));
    setImportError("");
    setShowImport(false);
    setImportText("");
    onLog(`Nice Agent's drafts imported for ${applied} item${applied === 1 ? "" : "s"} — ready for your review`, "nice-agent");
    toast.success(`${applied} AI draft${applied === 1 ? "" : "s"} imported`);
    if (applied > 0 && nextItems.every((it) => it.ai.source === "ai" && it.title.trim())) {
      onBatchUpdate({ status: "ready" });
      onLog("All items drafted — batch is ready for your review", "nice-agent");
    }
  }

  /* ---------- photo cleanup ---------- */

  async function runCleanup(item: ShootItem, photoId: string) {
    const photo = photoById.get(photoId);
    if (!photo) return;
    const preset = item.photoPreset === "white" ? WHITE_PRESET : item.photoPreset === "near-white" ? NEAR_WHITE_PRESET : ORIGINAL_PRESET;
    const opts: CleanupOptions = { ...preset, rotate: cleanupRotate };
    setCleaning(true);
    try {
      const blob = await applyCleanup(photo.url, opts);
      const file = new File([blob], `${slugify(item.title || "photo")}-clean.jpg`, { type: "image/jpeg" });
      const uploaded = await uploadPhotoToSupabase("library", file, `shoot/${batch.id}/cleaned`);
      if (!uploaded) {
        toast.error("Could not save the cleaned photo — check your connection");
        return;
      }
      onUpdate(item.id, {
        cleanedUrls: { ...item.cleanedUrls, [photoId]: uploaded.url },
        photoState: { ...item.photoState, [photoId]: "cleaned" },
      });
      onLog(`Cleaned photo for “${item.title || "untitled item"}” (white preset)`, "nice-agent");
      toast.success("Cleaned photo saved — original kept");
    } catch {
      toast.error("Photo cleanup failed for this photo");
    } finally {
      setCleaning(false);
    }
  }

  function revertPhoto(item: ShootItem, photoId: string) {
    const cleanedUrls = { ...item.cleanedUrls };
    delete cleanedUrls[photoId];
    onUpdate(item.id, {
      cleanedUrls,
      photoState: { ...item.photoState, [photoId]: "original" },
    });
    toast.success("Reverted to the original photo");
  }

  /* ---------- review: create in Stock + approve ---------- */

  async function approveItem(item: ShootItem, quiet = false) {
    if (!isReady(item)) return;
    let linkedId = item.linkedItemId;
    if (!linkedId) {
      const stock: Item = {
        ...emptyItem(),
        id: newItemId(),
        title: item.title,
        description: item.masterDescription,
        category: item.category || "Other Vintage",
        eraBrand: item.eraBrand,
        condition: item.condition,
        completeness: item.completeness,
        cost: item.cost,
        askingPrice: item.price,
        // Pickup is Marketplace-only and always the same — it lives on the
        // Stock item so the Marketplace listing can use it, nowhere else.
        pickupLocation: MARKETPLACE_PICKUP,
        status: "To list",
        priceNotes: item.lowestAccept > 0 ? `Lowest accept ${aud(item.lowestAccept)}.` : "",
        photos: item.photoIds.map((pid) => item.cleanedUrls[pid] ?? photoById.get(pid)?.url ?? "").filter(Boolean),
      };
      const ok = await saveItem(stock);
      if (!ok) {
        toast.error("Could not create the item in Stock — try again");
        return;
      }
      linkedId = stock.id;
    }
    onUpdate(item.id, { linkedItemId: linkedId, approved: true, workStatus: "ready-to-post", stage: "publish" });
    onLog(`Approved “${item.title}” — created in Stock, ready to post`, "you");
    if (!quiet) {
      toast.success("Approved — created in Stock, ready to post");
      const next = items.find((i) => !i.approved && i.id !== item.id);
      if (next) onSelect(next.id);
    }
  }

  if (items.length === 0) {
    return (
      <Card className="mt-4">
        <CardContent className="py-10 text-center text-sm text-muted-foreground">No items yet.</CardContent>
      </Card>
    );
  }
  if (!selected) return null;

  const priceSheetItem = priceSheetId ? items.find((i) => i.id === priceSheetId) || null : null;
  const summary = priceSummary(selected);
  const nets = platformNetsFor(selected);
  const checks = readiness(selected);

  return (
    <div className="mt-4 grid gap-4">
      {handedOver && (
        <Alert>
          <Sparkles className="size-4" />
          <AlertTitle>
            {batch.status === "queued" ? "Handed over — Nice Agent has this batch" : "Nice Agent is working on this batch"}
          </AlertTitle>
        </Alert>
      )}

      {/* ---------- Review: one item, one screen, one decision ---------- */}
      <div className="grid min-w-0 gap-4">
        {/* Queue header — where you are, what's left. */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="text-sm font-medium tabular-nums">
            Item {selectedIdx + 1} of {items.length}
          </p>
          <p className="text-sm text-muted-foreground tabular-nums">
            {items.filter((i) => i.approved).length} approved ·{" "}
            {items.filter((i) => !i.approved && isReady(i)).length} ready ·{" "}
            {items.filter((i) => needsGroupingCall(i)).length} need your call
          </p>
          <div className="flex flex-wrap gap-1.5" aria-label="Items in this batch">
            {items.map((it, i) => (
              <Button
                key={it.id}
                size="sm"
                variant={it.id === selected.id ? "default" : "outline"}
                onClick={() => onSelect(it.id)}
                title={it.title || `Item ${i + 1}`}
                aria-label={`Item ${i + 1}${it.approved ? ", approved" : needsGroupingCall(it) ? ", needs your call" : isReady(it) ? ", ready" : ""}`}
              >
                <span
                  className={cn(
                    "size-2 rounded-full",
                    it.approved
                      ? "bg-emerald-500"
                      : needsGroupingCall(it)
                        ? "bg-amber-500"
                        : isReady(it)
                          ? "bg-sky-500"
                          : "bg-muted-foreground/40",
                  )}
                />
                {it.photoIds[0] && photoById.get(it.photoIds[0]) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photoById.get(it.photoIds[0])!.url} alt="" className="size-6 rounded object-cover" />
                ) : null}
                {i + 1}
              </Button>
            ))}
          </div>
          {items.some((i) => !i.approved && isReady(i)) && (
            <Button
              size="sm"
              variant="outline"
              className="ml-auto"
              onClick={async () => {
                const ready = items.filter((i) => !i.approved && isReady(i));
                for (const it of ready) await approveItem(it, true);
                toast.success(`Approved ${ready.length} item${ready.length === 1 ? "" : "s"} — created in Stock`);
                const next = items.find((i) => !i.approved && !ready.includes(i));
                if (next) onSelect(next.id);
              }}
            >
              <BadgeCheck /> Approve all ready ({items.filter((i) => !i.approved && isReady(i)).length})
            </Button>
          )}
        </div>
        <Progress className="[&_[data-slot=progress-track]]:h-1" value={(items.filter((i) => i.approved).length / Math.max(items.length, 1)) * 100} />

        <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,720px)_minmax(0,1fr)]">
          {/* Photos — the evidence, always visible. */}
          <div className="grid min-w-0 gap-3 lg:sticky lg:top-20">
            <div className="flex aspect-[4/3] max-h-[52vh] w-full items-center justify-center overflow-hidden rounded-2xl bg-white ring-1 ring-foreground/10">
              {selected.photoIds.length > 0 ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={
                    showAfter
                      ? (selected.cleanedUrls[selected.photoIds[Math.min(heroIdx, selected.photoIds.length - 1)]] ??
                        photoById.get(selected.photoIds[Math.min(heroIdx, selected.photoIds.length - 1)])?.url)
                      : photoById.get(selected.photoIds[Math.min(heroIdx, selected.photoIds.length - 1)])?.url
                  }
                  alt={selected.title || "Item photo"}
                  className="h-full w-full object-contain p-4"
                />
              ) : (
                <p className="text-sm text-neutral-400">No photos</p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {selected.photoIds.map((pid, pi) => {
                const p = photoById.get(pid);
                if (!p) return null;
                const src = showAfter ? (selected.cleanedUrls[pid] ?? p.url) : p.url;
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => setHeroIdx(pi)}
                    aria-label={`Show photo ${pi + 1}${selected.cleanedUrls[pid] ? ", cleaned" : ""}`}
                    className={cn(
                      "relative flex size-16 items-center justify-center overflow-hidden rounded-lg bg-white ring-1 transition",
                      pi === heroIdx ? "ring-2 ring-brand" : "ring-foreground/10 hover:ring-foreground/30",
                    )}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt="" loading="lazy" className="h-full w-full object-contain p-1" />
                    {selected.cleanedUrls[pid] && (
                      <span className="absolute right-0.5 bottom-0.5 flex size-4 items-center justify-center rounded-full bg-emerald-600 text-white">
                        <Check className="size-2.5" />
                      </span>
                    )}
                  </button>
                );
              })}
              <span className="text-xs text-muted-foreground tabular-nums">
                {selected.photoIds.filter((pid) => selected.cleanedUrls[pid]).length} of{" "}
                {selected.photoIds.length} cleaned
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setShowAfter((v) => !v)}>
                {showAfter ? "Show originals" : "Show cleaned"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={cleaning || selected.photoIds.length === 0}
                onClick={async () => {
                  for (const pid of selected.photoIds) {
                    if (!selected.cleanedUrls[pid]) await runCleanup(selected, pid);
                  }
                }}
              >
                <Wand2 /> {cleaning ? "Cleaning…" : "Clean all photos"}
              </Button>
              {selected.photoIds[heroIdx] && selected.cleanedUrls[selected.photoIds[heroIdx]] && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => revertPhoto(selected, selected.photoIds[heroIdx])}
                >
                  <RotateCw className="rotate-180" /> Revert this photo
                </Button>
              )}
            </div>
            {selected.ai.unsureAbout && (
              <Alert>
                <Info className="size-4" />
                <AlertDescription>Agent is unsure about: {selected.ai.unsureAbout}</AlertDescription>
              </Alert>
            )}
          </div>

          {/* Decisions — in the order you make them. */}
          <div className="grid min-w-0 gap-4">
            <section className="grid min-w-0 gap-3 overflow-hidden rounded-2xl p-5 ring-1 ring-foreground/10">
              <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                <span className={cn("flex size-6 items-center justify-center rounded-full text-xs", !needsGroupingCall(selected) ? "bg-emerald-600 text-white" : "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200")}>
                  {!needsGroupingCall(selected) ? <Check className="size-3.5" /> : "1"}
                </span>
                1 · Is this one item?
              </h3>
              {needsGroupingCall(selected) ? (
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    onClick={() => {
                      onUpdate(selected.id, { groupUnsure: false, groupConfidence: "high", workStatus: "waiting-review" });
                      onLog(`You confirmed the bundling for “${selected.title || "untitled item"}”`, "you");
                      toast.success("Bundling confirmed");
                    }}
                  >
                    <Check /> Yes, one item
                  </Button>
                  <span className="text-sm text-muted-foreground">Agent wasn't sure — split or merge under More.</span>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {selected.photoIds.length} photo{selected.photoIds.length === 1 ? "" : "s"}, bundled as one item.
                </p>
              )}
              <details>
                <summary className="cursor-pointer text-sm font-medium text-muted-foreground">More — split, merge, move a photo</summary>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Select onValueChange={(v) => onSplit(selected, Number(v))}>
                    <SelectTrigger className="w-[170px]" aria-label="Split this item">
                      <Scissors className="size-4" />
                      <SelectValue placeholder="Split after photo…" />
                    </SelectTrigger>
                    <SelectContent>
                      {selected.photoIds.slice(1).map((_, i) => (
                        <SelectItem key={i} value={String(i + 1)}>Split after photo {i + 1}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select onValueChange={(targetId) => onMerge(selected, String(targetId))} disabled={items.length < 2}>
                    <SelectTrigger className="w-[150px]" aria-label="Merge with another item">
                      <Merge className="size-4" />
                      <SelectValue placeholder="Merge with…" />
                    </SelectTrigger>
                    <SelectContent>
                      {items.filter((i) => i.id !== selected.id).map((other) => (
                        <SelectItem key={other.id} value={other.id}>Item {items.indexOf(other) + 1}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {!needsGroupingCall(selected) && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        onUpdate(selected.id, { groupUnsure: true, groupConfidence: "low", workStatus: "needs-call" });
                        toast.success("Flagged — stays in “Needs your call”");
                      }}
                    >
                      <Flag /> Not sure
                    </Button>
                  )}
                </div>
              </details>
            </section>

            <section className="grid min-w-0 gap-3 overflow-hidden rounded-2xl p-5 ring-1 ring-foreground/10">
              <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                {(() => {
                  const filled = Boolean(selected.title.trim() && selected.category && selected.condition.trim());
                  const conflict =
                    selected.ai.confidence !== null &&
                    selected.ai.alternatives.some((a) => a.confidence > (selected.ai.confidence ?? 0));
                  return (
                    <>
                      <span className={cn("flex size-6 items-center justify-center rounded-full text-xs", filled && !conflict ? "bg-emerald-600 text-white" : "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200")}>
                        {filled && !conflict ? <Check className="size-3.5" /> : "2"}
                      </span>
                      2 · What is it?
                      {selected.ai.confidence !== null && confidenceBadge(selected.ai.confidence)}
                      {conflict && (
                        <span className="text-xs font-medium text-amber-700 dark:text-amber-300">
                          An alternative scored higher — check the pick
                        </span>
                      )}
                    </>
                  );
                })()}
              </h3>
              {selected.ai.alternatives.length > 0 && (
                <div className="grid gap-2">
                  {selected.ai.alternatives.map((alt, i) => (
                    <Button
                      key={i}
                      variant={selected.title === alt.label ? "default" : "outline"}
                      className="h-auto w-full min-w-0 justify-between py-2 text-left whitespace-normal"
                      onClick={() => pickAlternative(selected, i)}
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{alt.label}</span>
                        <span className="block truncate text-xs opacity-70">{alt.note}</span>
                      </span>
                      <span className="shrink-0 text-xs tabular-nums">{alt.confidence}%</span>
                    </Button>
                  ))}
                </div>
              )}
              <div className="grid gap-1.5">
                <Label htmlFor="shoot-title">Title</Label>
                <Input id="shoot-title" value={selected.title} onChange={(e) => editField(selected, "title", e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
                <div className="grid gap-1.5">
                  <Label htmlFor="shoot-category">Category</Label>
                  <Select value={selected.category || ""} onValueChange={(v) => editField(selected, "category", v)}>
                    <SelectTrigger id="shoot-category" className="w-full min-w-0"><SelectValue placeholder="Pick" /></SelectTrigger>
                    <SelectContent>
                      {CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="shoot-condition">Condition</Label>
                  <Select value={selected.condition || ""} onValueChange={(v) => editField(selected, "condition", v)}>
                    <SelectTrigger id="shoot-condition" className="w-full min-w-0"><SelectValue placeholder="Pick" /></SelectTrigger>
                    <SelectContent>
                      {CONDITIONS.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <details>
                <summary className="cursor-pointer text-sm font-medium text-muted-foreground">More details</summary>
                <div className="mt-3 grid gap-3">
                  <div className="grid gap-1.5">
                    <Label htmlFor="shoot-era">Era / brand</Label>
                    <Input id="shoot-era" value={selected.eraBrand} onChange={(e) => editField(selected, "eraBrand", e.target.value)} />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="shoot-complete">Completeness / what's included</Label>
                    <Input id="shoot-complete" value={selected.completeness} onChange={(e) => editField(selected, "completeness", e.target.value)} />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="shoot-flaws">Flaws</Label>
                    <Textarea id="shoot-flaws" value={selected.flaws} onChange={(e) => editField(selected, "flaws", e.target.value)} rows={2} />
                  </div>
                  <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
                    <div className="grid gap-1.5">
                      <Label htmlFor="shoot-cost">Paid ($)</Label>
                      <Input id="shoot-cost" type="number" min="0" value={selected.cost || ""} onChange={(e) => editField(selected, "cost", Number(e.target.value) || 0)} />
                    </div>
                    <div className="grid gap-1.5">
                      <Label htmlFor="shoot-weight">Weight (g)</Label>
                      <Input id="shoot-weight" type="number" min="0" value={selected.weightGrams || ""} onChange={(e) => editField(selected, "weightGrams", Number(e.target.value) || 0)} />
                    </div>
                  </div>
                </div>
              </details>
            </section>

            <section className="grid min-w-0 gap-3 overflow-hidden rounded-2xl p-5 ring-1 ring-foreground/10">
              <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                <span className={cn("flex size-6 items-center justify-center rounded-full text-xs", selected.price > 0 ? "bg-emerald-600 text-white" : "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200")}>
                  {selected.price > 0 ? <Check className="size-3.5" /> : "3"}
                </span>
                3 · Price
              </h3>
              <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
                <div className="grid gap-1.5">
                  <Label htmlFor="shoot-price">Asking ($)</Label>
                  <Input id="shoot-price" type="number" min="0" value={selected.price || ""} onChange={(e) => editField(selected, "price", Number(e.target.value) || 0)} />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="shoot-floor">Lowest accept ($)</Label>
                  <Input id="shoot-floor" type="number" min="0" value={selected.lowestAccept || ""} onChange={(e) => editField(selected, "lowestAccept", Number(e.target.value) || 0)} />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <span className="tabular-nums">
                  {summary.stats.count > 0
                    ? `${summary.stats.count} sold comps · median ${summary.stats.median !== null ? aud(summary.stats.median) : "—"}${summary.suggested !== null ? ` · suggested ${aud(summary.suggested)}` : ""}`
                    : "No sold comps yet"}
                </span>
                <Button variant="outline" size="sm" onClick={() => setPriceSheetId(selected.id)}>Comps</Button>
                {summary.suggested !== null && summary.suggested !== selected.price && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      onUpdate(selected.id, { price: summary.suggested ?? selected.price, lowestAccept: summary.floor ?? selected.lowestAccept });
                      toast.success(`Price set to ${aud(summary.suggested ?? 0)}`);
                    }}
                  >
                    Use suggested
                  </Button>
                )}
              </div>
            </section>

            <section className="grid min-w-0 gap-3 overflow-hidden rounded-2xl p-5 ring-1 ring-foreground/10">
              <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                <span className={cn("flex size-6 items-center justify-center rounded-full text-xs", selected.masterDescription.trim().length > 20 ? "bg-emerald-600 text-white" : "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200")}>
                  {selected.masterDescription.trim().length > 20 ? <Check className="size-3.5" /> : "4"}
                </span>
                4 · Listing copy
              </h3>
              <Textarea
                id="master-desc"
                aria-label="Master description"
                rows={4}
                value={selected.masterDescription}
                onChange={(e) => editField(selected, "masterDescription", e.target.value)}
              />
              <details>
                <summary className="cursor-pointer text-sm font-medium text-muted-foreground">Platform versions</summary>
                <div className="mt-3 grid gap-3">
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-fit"
                    onClick={() => {
                      const copy = generateAllCopy(selected, MARKETPLACE_PICKUP);
                      onUpdate(selected.id, { copy });
                      toast.success("All four platform versions generated");
                    }}
                  >
                    <Wand2 /> Generate all four
                  </Button>
                  <Tabs value={reviewPlatform} onValueChange={(v) => setReviewPlatform(v as ShootPlatform)}>
                    <TabsList className="flex flex-wrap">
                      {PLATFORM_TABS.map((p) => <TabsTrigger key={p} value={p}>{p}</TabsTrigger>)}
                    </TabsList>
                    {PLATFORM_TABS.map((p) => (
                      <TabsContent key={p} value={p} className="grid gap-2">
                        <Textarea
                          aria-label={`${p} listing`}
                          rows={6}
                          value={selected.copy[p]}
                          onChange={(e) =>
                            onUpdate(selected.id, {
                              copy: { ...selected.copy, [p]: e.target.value },
                              copyEdited: { ...selected.copyEdited, [p]: true },
                            })
                          }
                        />
                      </TabsContent>
                    ))}
                  </Tabs>
                </div>
              </details>
            </section>
          </div>
        </div>

        {/* Decision bar — always in reach. */}
        <div className="sticky bottom-16 z-10 flex flex-wrap items-center gap-2 rounded-2xl bg-background p-3 shadow-lg ring-1 ring-foreground/10 lg:bottom-4">
          <Button
            variant="outline"
            disabled={selectedIdx <= 0}
            onClick={() => onSelect(items[selectedIdx - 1].id)}
          >
            <ChevronLeft /> Prev
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              const next = items.find((i, idx) => idx > selectedIdx && !i.approved) ?? items.find((i) => !i.approved && i.id !== selected.id);
              if (next) onSelect(next.id);
              else toast.info("Nothing left unapproved");
            }}
          >
            Skip
          </Button>
          {!isReady(selected) && !selected.approved && (
            <p className="text-xs text-muted-foreground">
              Waiting on: {checks.filter((c) => !c.done).map((c) => c.label.toLowerCase()).join(", ")}
            </p>
          )}
          {selected.approved && <p className="text-xs font-medium text-emerald-600">Approved — in Stock</p>}
          {items.length > 0 && items.every((i) => i.approved) ? (
            <Button className="ml-auto" onClick={() => onStage("publish")}>
              Go to Publish <ArrowRight />
            </Button>
          ) : (
            <Button
              className="ml-auto"
              disabled={!isReady(selected) || selected.approved}
              onClick={() => void approveItem(selected)}
            >
              <BadgeCheck /> Approve &amp; next
            </Button>
          )}
        </div>
      </div>

      {/* ---------- Price comps drawer ---------- */}
      <Sheet open={priceSheetId !== null} onOpenChange={(open) => { if (!open) setPriceSheetId(null); }}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          {priceSheetItem && (
            <>
              <SheetHeader>
                <SheetTitle>Sold comps — {priceSheetItem.title || "untitled item"}</SheetTitle>
              </SheetHeader>
              <div className="mt-4 grid gap-3">
                <div className="grid gap-2 rounded-lg border p-3">
                  <p className="text-sm font-medium">Median {(() => { const s = compStats(priceSheetItem.comps.filter((c) => !c.excluded && c.match !== "flagged")); return s.median !== null ? aud(s.median) : "—"; })()} · {priceSheetItem.comps.filter((c) => !c.excluded).length} comps</p>
                  <p className="text-sm text-muted-foreground">
                    Suggested ({priceSheetItem.strategy}): {(() => { const s = priceSummary(priceSheetItem); return s.suggested !== null ? aud(s.suggested) : "—"; })()} · Lowest accept: {priceSheetItem.lowestAccept > 0 ? aud(priceSheetItem.lowestAccept) : "set it below"}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(["market", "move", "top"] as const).map((s) => (
                      <Button key={s} size="sm" variant={priceSheetItem.strategy === s ? "default" : "outline"} onClick={() => onUpdate(priceSheetItem.id, { strategy: s })}>
                        {s === "market" ? "At median" : s === "move" ? "−10% to move" : "+10% top"}
                      </Button>
                    ))}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const s = priceSummary(priceSheetItem);
                        if (s.suggested !== null) {
                          onUpdate(priceSheetItem.id, { price: s.suggested, lowestAccept: s.floor ?? priceSheetItem.lowestAccept });
                          toast.success(`Price set to ${aud(s.suggested)}`);
                        }
                      }}
                    >
                      Apply suggested
                    </Button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="grid gap-1">
                      <Label htmlFor="fee-model">Fee model</Label>
                      <Select value={priceSheetItem.feeModelId} onValueChange={(v) => onUpdate(priceSheetItem.id, { feeModelId: String(v) })}>
                        <SelectTrigger id="fee-model"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {FEE_PRESETS.map((m) => (
                            <SelectItem key={m.id} value={m.id}>{m.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid gap-1">
                      <Label htmlFor="lowest-accept">Lowest accept ($)</Label>
                      <Input id="lowest-accept" type="number" min="0" value={priceSheetItem.lowestAccept || ""} onChange={(e) => editField(priceSheetItem, "lowestAccept", Number(e.target.value) || 0)} />
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Platform</TableHead>
                          <TableHead>Fee</TableHead>
                          <TableHead>Net</TableHead>
                          <TableHead>Profit</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {platformNetsFor(priceSheetItem).map((n) => (
                          <TableRow key={n.model.id}>
                            <TableCell>{n.model.platform}</TableCell>
                            <TableCell className="tabular-nums">{aud(n.fee)}</TableCell>
                            <TableCell className="tabular-nums">{aud(n.net)}</TableCell>
                            <TableCell className={cn("tabular-nums", n.profit < 0 && "font-medium text-destructive")}>{aud(n.profit)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
                {priceSheetItem.comps.map((c) => (
                  <div key={c.id} className={cn("flex items-start justify-between gap-2 rounded-lg border p-3", c.excluded && "opacity-50")}>
                    <div>
                      <p className="text-sm font-medium">{c.label}</p>
                      <p className="text-xs text-muted-foreground">
                        {aud(c.price)} · {c.source} · {c.condition} · {c.dateSold || "date unknown"}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Select value={c.match} onValueChange={(v) => onUpdate(priceSheetItem.id, { comps: priceSheetItem.comps.map((x) => (x.id === c.id ? { ...x, match: v as typeof c.match } : x)) })}>
                        <SelectTrigger className="w-[110px]" aria-label="Match quality"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="exact">Exact</SelectItem>
                          <SelectItem value="close">Close</SelectItem>
                          <SelectItem value="flagged">Flagged</SelectItem>
                        </SelectContent>
                      </Select>
                      <Button size="sm" variant="outline" onClick={() => onUpdate(priceSheetItem.id, { comps: priceSheetItem.comps.map((x) => (x.id === c.id ? { ...x, excluded: !x.excluded } : x)) })}>
                        {c.excluded ? "Include" : "Exclude"}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => onUpdate(priceSheetItem.id, { comps: priceSheetItem.comps.filter((x) => x.id !== c.id) })} aria-label="Delete comp">
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                ))}
                <AddCompForm
                  onAdd={(comp) => onUpdate(priceSheetItem.id, { comps: [...priceSheetItem.comps, comp] })}
                />
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* ---------- Import AI drafts ---------- */}
      <Dialog open={showImport} onOpenChange={setShowImport}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Import AI drafts from Nice Agent</DialogTitle>
          </DialogHeader>
          <Textarea
            rows={10}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            className="font-mono text-xs"
          />
          {importError && <p className="text-sm text-destructive">{importError}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowImport(false)}>Cancel</Button>
            <Button onClick={importDrafts}>Import drafts</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showSummary} onOpenChange={setShowSummary}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Batch summary copied</DialogTitle>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setShowSummary(false)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AddCompForm({ onAdd }: { onAdd: (comp: import("@/lib/shoot").ShootComp) => void }) {
  const [label, setLabel] = useState("");
  const [price, setPrice] = useState("");
  const [source, setSource] = useState("eBay AU sold");
  const [condition, setCondition] = useState("");
  const [dateSold, setDateSold] = useState("");
  return (
    <div className="grid gap-2 rounded-lg border p-3">
      <p className="text-sm font-medium">Add a sold comp</p>
      <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="What sold" />
      <div className="grid grid-cols-2 gap-2">
        <Input type="number" min="0" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Sold price ($)" aria-label="Sold price" />
        <Input type="date" value={dateSold} onChange={(e) => setDateSold(e.target.value)} aria-label="Date sold" />
        <Input value={source} onChange={(e) => setSource(e.target.value)} placeholder="Source" aria-label="Source" />
        <Input value={condition} onChange={(e) => setCondition(e.target.value)} placeholder="Condition" aria-label="Condition" />
      </div>
      <Button
        size="sm"
        disabled={!label.trim() || !price}
        onClick={() => {
          onAdd({
            id: `comp-${Date.now()}`,
            label: label.trim(),
            price: Number(price) || 0,
            source: source.trim() || "eBay AU sold",
            condition: condition.trim(),
            dateSold,
            match: "close",
            excluded: false,
          });
          setLabel("");
          setPrice("");
          setCondition("");
          setDateSold("");
        }}
      >
        <Plus /> Add comp
      </Button>
    </div>
  );
}
