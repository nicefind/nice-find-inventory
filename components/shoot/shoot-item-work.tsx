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
  Package,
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  SheetDescription,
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
  /** Split / merge live here too — grouping is the FIRST review step. */
  onSplit: (item: ShootItem, atIndex: number) => void;
  onMerge: (item: ShootItem) => void;
}

const CONDITIONS = ["New", "Like new", "Very good", "Good", "Acceptable", "For parts"];
const PLATFORM_TABS: ShootPlatform[] = ["eBay", "Marketplace", "Depop", "Vinted"];

function confidenceBadge(conf: number | null) {
  if (conf === null) return <Badge variant="outline">No AI suggestion yet</Badge>;
  if (conf >= 75) return <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">High confidence {conf}%</Badge>;
  if (conf >= 50) return <Badge className="bg-amber-100 text-amber-900 hover:bg-amber-100 dark:bg-amber-950 dark:text-amber-200">Medium confidence {conf}%</Badge>;
  return <Badge variant="destructive">Low confidence {conf}% — check carefully</Badge>;
}

export function ShootItemWork(props: ShootItemWorkProps) {
  const { batch, items, photoById, stage, selectedId, onSelect, onUpdate, onStage, saveItem, onBatchUpdate, onLog, onSplit, onMerge } = props;
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState("");
  const [importError, setImportError] = useState("");
  const [showSummary, setShowSummary] = useState(false);
  const [priceSheetId, setPriceSheetId] = useState<string | null>(null);
  const [reviewPlatform, setReviewPlatform] = useState<ShootPlatform>("eBay");
  const [cleaning, setCleaning] = useState(false);
  const [showAfter, setShowAfter] = useState(true);
  const [cleanupRotate, setCleanupRotate] = useState(0);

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
      onLog(`Cleaned photo for “${item.title || "untitled item"}” (white preset, 1:1)`, "nice-agent");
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

  async function approveItem(item: ShootItem) {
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
    toast.success("Approved — created in Stock, ready to post");
    const next = items.find((i) => !i.approved && i.id !== item.id);
    if (next) onSelect(next.id);
  }

  if (items.length === 0) {
    return (
      <Card className="mt-4">
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          No items in this batch yet — upload photos first.
        </CardContent>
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
          <AlertDescription>
            You do not need to do anything until it is ready for your review. The activity log shows what has
            been done so far. You can still look around below — nothing here publishes anything.
          </AlertDescription>
        </Alert>
      )}

      {/* Item picker + Muse handover tools */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon-sm" disabled={selectedIdx <= 0} onClick={() => onSelect(items[selectedIdx - 1].id)} aria-label="Previous item">
            <ChevronLeft />
          </Button>
          <span className="min-w-16 text-center text-sm font-medium tabular-nums">
            {selectedIdx + 1} / {items.length}
          </span>
          <Button variant="outline" size="icon-sm" disabled={selectedIdx >= items.length - 1} onClick={() => onSelect(items[selectedIdx + 1].id)} aria-label="Next item">
            <ArrowRight />
          </Button>
        </div>
        <Badge variant="secondary">{ITEM_WORK_LABEL[selected.workStatus]}</Badge>
        {selected.isBundle && (
          <Badge className="gap-1">
            <Package className="size-3" /> Bundle lot
          </Badge>
        )}
        {selected.ai.confidence !== null && confidenceBadge(selected.ai.confidence)}
        {stage === "review" && items.some((i) => needsGroupingCall(i)) && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              const first = items.find((i) => needsGroupingCall(i));
              if (first) onSelect(first.id);
            }}
          >
            <Flag /> {items.filter((i) => needsGroupingCall(i)).length} need your call — review first
          </Button>
        )}
        <div className="ml-auto flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={copySummaryForMuse}>
            <ClipboardCopy /> Copy batch for Muse
          </Button>
          <Button variant="outline" size="sm" onClick={() => setShowImport(true)}>
            <Wand2 /> Import AI drafts
          </Button>
        </div>
      </div>

      {/* ---------- Identify ---------- */}
      {stage === "identify" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Photos</CardTitle>
              <CardDescription>
                Hero first. Cleanup is a light + white-balance pass (1:1, 1600px) — not background removal.
                The original is always kept; pale or reflective items still need your eye on the edges.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Label htmlFor="photo-preset" className="text-sm">Preset</Label>
                <Select value={selected.photoPreset} onValueChange={(v) => onUpdate(selected.id, { photoPreset: v as ShootItem["photoPreset"] })}>
                  <SelectTrigger id="photo-preset" className="w-[170px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="white">Crisp white</SelectItem>
                    <SelectItem value="near-white">Soft near-white</SelectItem>
                    <SelectItem value="original">Keep original</SelectItem>
                  </SelectContent>
                </Select>
                <Button variant="outline" size="sm" onClick={() => setShowAfter((s) => !s)}>
                  {showAfter ? "Show original" : "Show cleaned"}
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {selected.photoIds.map((pid, pi) => {
                  const p = photoById.get(pid);
                  if (!p) return null;
                  const cleaned = selected.cleanedUrls[pid];
                  const src = showAfter && cleaned ? cleaned : p.url;
                  return (
                    <span key={pid} className="relative overflow-hidden rounded-lg border">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt={`Photo ${pi + 1}`} className="aspect-square w-full object-cover" />
                      {pi === 0 && <Badge className="absolute top-1 left-1 px-1 py-0 text-[10px]">Hero</Badge>}
                      {pid === selected.anchorPhotoId && (
                        <Badge variant="secondary" className="absolute bottom-1 left-1 px-1 py-0 text-[10px]">Bundle shot</Badge>
                      )}
                      {selected.photoState[pid] === "cleaned" && (
                        <Badge variant="secondary" className="absolute right-1 bottom-1 px-1 py-0 text-[10px]">Cleaned</Badge>
                      )}
                      <span className="absolute bottom-1 left-1 flex gap-1">
                        <Button size="icon-sm" variant="secondary" disabled={cleaning} onClick={() => void runCleanup(selected, pid)} aria-label="Clean up this photo" title="Clean up (light + white balance)">
                          <Wand2 />
                        </Button>
                        {cleaned && (
                          <Button size="icon-sm" variant="secondary" onClick={() => revertPhoto(selected, pid)} aria-label="Revert to original" title="Revert to original">
                            <RotateCw className="rotate-180" />
                          </Button>
                        )}
                      </span>
                    </span>
                  );
                })}
              </div>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Label htmlFor="rotate" className="shrink-0">Rotate before cleanup</Label>
                <Select value={String(cleanupRotate)} onValueChange={(v) => setCleanupRotate(Number(v))}>
                  <SelectTrigger id="rotate" className="w-[110px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">0°</SelectItem>
                    <SelectItem value="90">90°</SelectItem>
                    <SelectItem value="180">180°</SelectItem>
                    <SelectItem value="270">270°</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Identify</CardTitle>
              <CardDescription>
                AI suggestions are drafts with a confidence score — never facts. Correcting the identity is
                one click, and it marks the price stale so it gets re-checked.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              {selected.ai.alternatives.length > 0 && (
                <div className="grid gap-2">
                  <Label>AI alternatives — pick the right one</Label>
                  {selected.ai.alternatives.map((alt, i) => (
                    <Button
                      key={i}
                      variant={selected.title === alt.label ? "default" : "outline"}
                      className="h-auto justify-between py-2 text-left"
                      onClick={() => pickAlternative(selected, i)}
                    >
                      <span>
                        <span className="block font-medium">{alt.label}</span>
                        <span className="block text-xs text-muted-foreground">{alt.note}</span>
                      </span>
                      <span className="text-xs tabular-nums">{alt.confidence}%</span>
                    </Button>
                  ))}
                </div>
              )}
              {selected.ai.unsureAbout && (
                <Alert>
                  <Info className="size-4" />
                  <AlertDescription>AI is unsure about: {selected.ai.unsureAbout}</AlertDescription>
                </Alert>
              )}
              <div className="grid gap-2">
                <Label htmlFor="shoot-title">Title {selected.ai.humanEdited.includes("title") ? <Badge variant="outline">Yours</Badge> : selected.ai.source === "ai" ? <Badge variant="secondary">AI</Badge> : null}</Label>
                <Input id="shoot-title" value={selected.title} onChange={(e) => editField(selected, "title", e.target.value)} placeholder="e.g. Hot Wheels '83 Chevy Silverado — Gulf, carded" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-2">
                  <Label htmlFor="shoot-category">Category</Label>
                  <Select value={selected.category || ""} onValueChange={(v) => editField(selected, "category", v)}>
                    <SelectTrigger id="shoot-category">
                      <SelectValue placeholder="Pick a category" />
                    </SelectTrigger>
                    <SelectContent>
                      {CATEGORIES.map((c) => (
                        <SelectItem key={c} value={c}>{c}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="shoot-condition">Condition</Label>
                  <Select value={selected.condition || ""} onValueChange={(v) => editField(selected, "condition", v)}>
                    <SelectTrigger id="shoot-condition">
                      <SelectValue placeholder="Pick a condition" />
                    </SelectTrigger>
                    <SelectContent>
                      {CONDITIONS.map((c) => (
                        <SelectItem key={c} value={c}>{c}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="shoot-era">Era / brand</Label>
                <Input id="shoot-era" value={selected.eraBrand} onChange={(e) => editField(selected, "eraBrand", e.target.value)} placeholder="e.g. 1985 Lanard Toys" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="shoot-complete">Completeness / what's included</Label>
                <Input id="shoot-complete" value={selected.completeness} onChange={(e) => editField(selected, "completeness", e.target.value)} placeholder="e.g. Loose, complete with accessory" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="shoot-flaws">Flaws (be honest — they go in the description)</Label>
                <Textarea id="shoot-flaws" value={selected.flaws} onChange={(e) => editField(selected, "flaws", e.target.value)} placeholder="e.g. Small paint chip on the roof, card creased at the top" rows={2} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-2">
                  <Label htmlFor="shoot-cost">What you paid ($)</Label>
                  <Input id="shoot-cost" type="number" min="0" value={selected.cost || ""} onChange={(e) => editField(selected, "cost", Number(e.target.value) || 0)} placeholder="0 if unknown" />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="shoot-weight">Weight (grams, for postage)</Label>
                  <Input id="shoot-weight" type="number" min="0" value={selected.weightGrams || ""} onChange={(e) => editField(selected, "weightGrams", Number(e.target.value) || 0)} placeholder="e.g. 250" />
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => onStage("group")}>Back to grouping</Button>
                <Button onClick={() => onStage("price")}>Continue to price <ArrowRight /></Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* ---------- Price ---------- */}
      {stage === "price" && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Price from sold comps — never asking prices</CardTitle>
            <CardDescription>
              Paste 3–5 sold sales per item (eBay “Sold items”, AU only, last 30–90 days, same condition).
              The median sets the suggestion; you set the price. Net updates live as the price changes.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Item</TableHead>
                    <TableHead>Comps</TableHead>
                    <TableHead>Median</TableHead>
                    <TableHead>Suggested</TableHead>
                    <TableHead>Your price</TableHead>
                    <TableHead>Lowest accept</TableHead>
                    <TableHead>Net (eBay)</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((it) => {
                    const s = priceSummary(it);
                    const ebayNet = platformNetsFor(it).find((n) => n.model.platform === "eBay");
                    return (
                      <TableRow key={it.id} className={cn(selectedId === it.id && "bg-muted/50")}>
                        <TableCell className="max-w-48">
                          <button type="button" className="text-left font-medium hover:underline" onClick={() => onSelect(it.id)}>
                            {it.title || `Item ${items.indexOf(it) + 1}`}
                          </button>
                          <span className="block text-xs text-muted-foreground">{ITEM_WORK_LABEL[it.workStatus]}</span>
                        </TableCell>
                        <TableCell className="tabular-nums">{s.stats.count}</TableCell>
                        <TableCell className="tabular-nums">{s.stats.median !== null ? aud(s.stats.median) : "—"}</TableCell>
                        <TableCell className="tabular-nums">{s.suggested !== null ? aud(s.suggested) : "—"}</TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            min="0"
                            className="w-24"
                            aria-label={`Price for ${it.title || "item"}`}
                            value={it.price || ""}
                            onChange={(e) => editField(it, "price", Number(e.target.value) || 0)}
                          />
                        </TableCell>
                        <TableCell className="tabular-nums">{it.lowestAccept > 0 ? aud(it.lowestAccept) : "—"}</TableCell>
                        <TableCell className={cn("tabular-nums", ebayNet && ebayNet.profit < 0 && "text-destructive font-medium")}>
                          {ebayNet ? aud(ebayNet.net) : "—"}
                        </TableCell>
                        <TableCell>
                          <Button variant="outline" size="sm" onClick={() => setPriceSheetId(it.id)}>Comps</Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            {summary.stats.count > 0 && summary.stats.count < 5 && (
              <Alert>
                <TriangleAlert className="size-4" />
                <AlertDescription>
                  Only {summary.stats.count} comp{summary.stats.count === 1 ? "" : "s"} for “{selected.title || "this item"}” — thin
                  evidence. Add more sold sales before trusting the suggestion.
                </AlertDescription>
              </Alert>
            )}
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => onStage("identify")}>Back to identify</Button>
              <Button onClick={() => onStage("review")}>Continue to review <ArrowRight /></Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ---------- Review ---------- */}
      {stage === "review" && (
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Write &amp; review — {selected.title || "untitled item"}</CardTitle>
              <CardDescription>
                One master description, then all four platform versions in one go. AI-written fields carry an
                AI badge; anything you edit loses it and is never overwritten.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              {/* Grouping FIRST — a grouping error must not cascade into a wrong listing. */}
              <div className={cn("grid gap-2 rounded-lg border p-3", selected.isBundle && "border-primary/60 bg-primary/[0.03]")}>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-medium">1 · Grouping — check this first</p>
                  {selected.isBundle && (
                    <Badge className="gap-1">
                      <Package className="size-3" /> Bundle lot
                    </Badge>
                  )}
                  {needsGroupingCall(selected) ? (
                    <Badge variant="destructive">Needs your call</Badge>
                  ) : (
                    <Badge variant="outline">Grouping sure</Badge>
                  )}
                </div>
                {selected.isBundle && (
                  <p className="text-sm text-muted-foreground">
                    Bundle lot — {selected.photoIds.length} photos, one price, one listing. Photos in order,
                    bundle shot first.
                  </p>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {selected.photoIds.map((pid, pi) => {
                    const p = photoById.get(pid);
                    if (!p) return null;
                    const src = selected.cleanedUrls[pid] ?? p.url;
                    return (
                      <span key={pid} className="relative w-16 overflow-hidden rounded-md border">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={src} alt={`Photo ${pi + 1}`} className="aspect-square w-full object-cover" />
                        {pi === 0 && <Badge className="absolute top-0.5 left-0.5 px-1 py-0 text-[10px]">Hero</Badge>}
                        {pid === selected.anchorPhotoId && (
                          <Badge variant="secondary" className="absolute bottom-0.5 left-0.5 px-1 py-0 text-[10px]">Bundle shot</Badge>
                        )}
                      </span>
                    );
                  })}
                </div>
                <div className="flex flex-wrap gap-2">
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
                  <Button size="sm" variant="outline" onClick={() => onMerge(selected)}>
                    <Merge /> Merge with next item
                  </Button>
                  <Button
                    size="sm"
                    variant={selected.isBundle ? "default" : "outline"}
                    onClick={() =>
                      onUpdate(selected.id, {
                        isBundle: !selected.isBundle,
                        anchorPhotoId: !selected.isBundle ? selected.anchorPhotoId || selected.photoIds[0] || "" : selected.anchorPhotoId,
                        groupConfidence: !selected.isBundle ? "high" : selected.groupConfidence,
                      })
                    }
                  >
                    <Package /> {selected.isBundle ? "Bundle lot ✓" : "Make bundle"}
                  </Button>
                  {needsGroupingCall(selected) ? (
                    <Button
                      size="sm"
                      onClick={() => {
                        onUpdate(selected.id, { groupUnsure: false, groupConfidence: "high", workStatus: "waiting-review" });
                        onLog(`You confirmed the grouping for “${selected.title || "untitled item"}”`, "you");
                        toast.success("Grouping confirmed — this item can be approved now");
                      }}
                    >
                      <Check /> Grouping looks right
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        onUpdate(selected.id, { groupUnsure: true, groupConfidence: "low", workStatus: "needs-call" });
                        toast.success("Flagged — stays in “Needs your call” until you decide");
                      }}
                    >
                      <Flag /> Not sure about this group
                    </Button>
                  )}
                </div>
                <Input
                  value={selected.groupNote}
                  onChange={(e) => onUpdate(selected.id, { groupNote: e.target.value })}
                  placeholder="Grouping note — e.g. two similar cars, check the base stamp"
                  aria-label="Grouping note"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="master-desc">Master description</Label>
                <Textarea
                  id="master-desc"
                  rows={5}
                  value={selected.masterDescription}
                  onChange={(e) => editField(selected, "masterDescription", e.target.value)}
                  placeholder="What it is, condition, flaws, what's included — the facts every platform version is built from."
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const copy = generateAllCopy(selected, MARKETPLACE_PICKUP);
                    onUpdate(selected.id, { copy });
                    toast.success("All four platform versions generated");
                  }}
                >
                  <Wand2 /> Generate all four listings
                </Button>
                <span className="self-center text-xs text-muted-foreground">
                  Regenerating never overwrites a version you edited by hand.
                </span>
              </div>
              <Tabs value={reviewPlatform} onValueChange={(v) => setReviewPlatform(v as ShootPlatform)}>
                <TabsList className="flex flex-wrap">
                  {PLATFORM_TABS.map((p) => (
                    <TabsTrigger key={p} value={p}>{p}</TabsTrigger>
                  ))}
                </TabsList>
                {PLATFORM_TABS.map((p) => (
                  <TabsContent key={p} value={p} className="grid gap-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor={`copy-${p}`}>{p} listing {selected.copyEdited[p] ? <Badge variant="outline">Yours</Badge> : selected.copy[p] ? <Badge variant="secondary">AI</Badge> : null}</Label>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          void copyText(selected.copy[p] || "").then((ok) => ok && toast.success(`${p} copy copied`));
                        }}
                      >
                        <ClipboardCopy /> Copy
                      </Button>
                    </div>
                    <Textarea
                      id={`copy-${p}`}
                      rows={8}
                      value={selected.copy[p]}
                      onChange={(e) => {
                        onUpdate(selected.id, {
                          copy: { ...selected.copy, [p]: e.target.value },
                          copyEdited: { ...selected.copyEdited, [p]: true },
                        });
                      }}
                      placeholder={`Write or generate the ${p} version…`}
                    />
                    <p className="text-xs text-muted-foreground">
                      {p === "eBay" ? "Detailed, specs and condition first — eBay buyers search on detail." : p === "Marketplace" ? "Local pickup in Adelaide front and centre." : p === "Depop" ? "Short, punchy, with hashtags — Depop shoppers scroll fast." : "Condition first, short and factual."}
                    </p>
                  </TabsContent>
                ))}
              </Tabs>
            </CardContent>
          </Card>

          <Card className="h-fit lg:sticky lg:top-20">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Readiness checklist</CardTitle>
              <CardDescription>The gate: approve is disabled until every row is green.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2">
              {checks.map((c) => (
                <p key={c.id} className="flex items-start gap-2 text-sm">
                  {c.done ? <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" /> : <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />}
                  <span>
                    <span className="font-medium">{c.label}</span>
                    {!c.done && <span className="block text-xs text-muted-foreground">{c.hint}</span>}
                  </span>
                </p>
              ))}
              <div className="mt-2 grid gap-2">
                <Button
                  disabled={!isReady(selected)}
                  onClick={() => void approveItem(selected)}
                >
                  <BadgeCheck /> Approve &amp; create in Stock
                </Button>
                <Button variant="outline" onClick={() => onStage("price")}>Back to price</Button>
                <Button variant="outline" onClick={() => onStage("publish")}>
                  Go to publish <ArrowRight />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Approving creates the item in Stock (status “To list”) so the dashboard, goal tracking and
                eBay draft flow can see it. Nothing is published by approving.
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* ---------- Price comps drawer ---------- */}
      <Sheet open={priceSheetId !== null} onOpenChange={(open) => { if (!open) setPriceSheetId(null); }}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          {priceSheetItem && (
            <>
              <SheetHeader>
                <SheetTitle>Sold comps — {priceSheetItem.title || "untitled item"}</SheetTitle>
                <SheetDescription>
                  Each comp is a real sale: price, where, condition, date. Flagged or excluded comps do not
                  count toward the median.
                </SheetDescription>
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
                  <p className="text-xs text-muted-foreground">
                    Fees are editable presets — verify them in Seller Hub / Depop Help Centre. eBay AU private
                    sellers under $25k/yr currently pay no selling fee; some guides still quote the old 13.1%.
                  </p>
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
            <DialogDescription>
              Paste the JSON block Nice Agent returned for this batch. Suggestions land with an AI badge and a
              confidence score. Anything you edited by hand is never overwritten.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            rows={10}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder='[{"shootItemId": "…", "title": "…", "category": "Diecast", "confidence": 82, "price": 25}]'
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
            <DialogDescription>
              Paste it to Nice Agent in chat. Nice Agent will identify, price and write the listings, then
              return a JSON block you import here with “Import AI drafts”.
            </DialogDescription>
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
      <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="What sold — e.g. Hot Wheels Gulf GT40, loose, mint" />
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
