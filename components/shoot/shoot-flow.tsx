"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  ChevronLeft,
  Flag,
  Handshake,
  Images,
  Keyboard,
  Merge,
  Package,
  Plus,
  Scissors,
  Trash2,
  TriangleAlert,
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
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Stepper } from "@/components/ui/stepper";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { getSupabase, isSupabaseConfigured, uploadPhotoToSupabase } from "@/lib/supabase";
import { resizeImageFile } from "@/lib/images";
import { newLibraryId, type Item, type LibraryPhoto } from "@/lib/types";
import {
  BATCH_STATUS_LABEL,
  BATCH_STATUS_STEPS,
  batchProgress,
  canHandOver,
  emptyShootBatch,
  emptyShootItem,
  handoverChecklist,
  loadBatches,
  loadShootItems,
  newActivity,
  newShootId,
  saveBatches,
  saveShootItems,
  SHOOT_STAGES,
  stageIndex,
  type ShootBatch,
  type ShootItem,
  type ShootStageId,
} from "@/lib/shoot";
import { ShootItemWork } from "./shoot-item-work";
import { ShootPublish } from "./shoot-publish";

interface ShootFlowProps {
  items: Item[];
  library: LibraryPhoto[];
  onLibraryChange: (photos: LibraryPhoto[]) => void;
  saveItem: (item: Item) => Promise<boolean>;
  patchItem: (id: string, patch: Partial<Item>) => void;
  onSendEbayDraft: (item: Item) => Promise<void>;
  onPublishEbay: (item: Item) => void;
}

const STAGE_IDS = SHOOT_STAGES.map((s) => s.id) as ShootStageId[];

export function ShootFlow(props: ShootFlowProps) {
  const { items, library, onLibraryChange, saveItem, patchItem, onSendEbayDraft, onPublishEbay } = props;
  const [batches, setBatches] = useState<ShootBatch[]>(() => loadBatches());
  const [shootItems, setShootItems] = useState<ShootItem[]>(() => loadShootItems());
  const [activeBatchId, setActiveBatchId] = useState<string | null>(null);
  const [stage, setStage] = useState<ShootStageId>("setup");
  const [showSetup, setShowSetup] = useState(false);
  const [setupDraft, setSetupDraft] = useState(() => emptyShootBatch());
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState({ done: 0, total: 0 });
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showHandover, setShowHandover] = useState(false);
  /** Opt-in bundle mode for the next upload: all photos in that upload
   *  become ONE bundle lot (one price, one listing) instead of one item
   *  per photo. Explicit flag — it overrides the auto-grouping guess. */
  const [uploadAsBundle, setUploadAsBundle] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => saveBatches(batches), [batches]);
  useEffect(() => saveShootItems(shootItems), [shootItems]);

  const activeBatch = batches.find((b) => b.id === activeBatchId) || null;
  const batchItems = useMemo(
    () => shootItems.filter((i) => i.batchId === activeBatchId),
    [shootItems, activeBatchId],
  );
  const photoById = useMemo(() => new Map(library.map((p) => [p.id, p])), [library]);
  const progress = activeBatch ? batchProgress(activeBatch.id, shootItems) : null;

  const updateBatch = useCallback((id: string, patch: Partial<ShootBatch>) => {
    setBatches((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch, updatedAt: new Date().toISOString() } : b)));
  }, []);

  const updateShootItem = useCallback((id: string, patch: Partial<ShootItem>) => {
    setShootItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, ...patch, updatedAt: new Date().toISOString() } : i)),
    );
  }, []);

  const setStageFor = useCallback(
    (next: ShootStageId) => {
      // Identify / Price / Review / Publish are Nice Agent's work after
      // handover, then Mitch's review — never Mitch's job before handover.
      // Before handover he only ever needs Setup, Upload and Group.
      if (
        activeBatch &&
        activeBatch.status === "draft" &&
        (next === "identify" || next === "price" || next === "review" || next === "publish")
      ) {
        toast.info("Hand over first — identifying, pricing and writing listings are Nice Agent's job after that.");
        return;
      }
      setStage(next);
      if (activeBatchId) updateBatch(activeBatchId, { stage: next });
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [activeBatch, activeBatchId, updateBatch],
  );

  function openBatch(batch: ShootBatch) {
    setActiveBatchId(batch.id);
    // A draft batch must never reopen inside Identify/Price/Review — those
    // stages are post-handover only. Land back in Group instead.
    const saved = batch.stage || "upload";
    const landed =
      batch.status === "draft" &&
      (saved === "identify" || saved === "price" || saved === "review" || saved === "publish")
        ? "group"
        : saved;
    setStage(landed);
    setSelectedItemId(null);
  }

  function createBatch() {
    const draft = { ...setupDraft, name: setupDraft.name.trim() || `Shoot — ${setupDraft.shootDate}` };
    setBatches((prev) => [draft, ...prev]);
    setActiveBatchId(draft.id);
    setStage("upload");
    setShowSetup(false);
    setSetupDraft(emptyShootBatch());
    toast.success(`Batch “${draft.name}” created — upload your photos`);
  }

  function logToBatch(batchId: string, text: string, actor: "you" | "nice-agent" | "system") {
    setBatches((prev) =>
      prev.map((b) => (b.id === batchId ? { ...b, log: [...b.log, newActivity(actor, text)] } : b)),
    );
  }

  /** The one explicit handover action. After this, the batch is in Nice
   *  Agent's queue — Mitch does nothing until it is ready for review. */
  function handOver() {
    if (!activeBatch) return;
    const count = batchItems.length;
    updateBatch(activeBatch.id, {
      status: "queued",
      handedOverAt: new Date().toISOString(),
      stage: "identify",
    });
    logToBatch(activeBatch.id, `You handed over ${count} item${count === 1 ? "" : "s"} — Nice Agent will identify, clean photos, price and write listings`, "you");
    setShootItems((prev) =>
      prev.map((i) => (i.batchId === activeBatch.id ? { ...i, workStatus: "queued" as const } : i)),
    );
    setShowHandover(false);
    setStage("identify");
    toast.success("Handed over — Nice Agent has the batch. Nothing for you to do until it's ready for review.");
  }

  /** Confirm the grouping is right — the handover gate and the first
   *  review step. Confident groups go to "high"; unsure ones stay flagged. */
  function confirmGroups() {
    if (!activeBatch) return;
    setShootItems((prev) =>
      prev.map((i) =>
        i.batchId === activeBatch.id && !i.groupUnsure
          ? { ...i, groupConfidence: "high" as const }
          : i,
      ),
    );
    updateBatch(activeBatch.id, { groupsConfirmed: true });
    logToBatch(activeBatch.id, "You confirmed the grouping looks right", "you");
    toast.success("Grouping confirmed — ready to hand over");
  }

  /** Mark a photo as the anchor (bundle) shot: the whole bundle together,
   *  first. Individual close-ups after it clearly belong to that bundle. */
  function markAnchor(item: ShootItem, photoId: string) {
    const photos = [...item.photoIds];
    const idx = photos.indexOf(photoId);
    if (idx > 0) {
      photos.splice(idx, 1);
      photos.unshift(photoId);
    }
    updateShootItem(item.id, { photoIds: photos, anchorPhotoId: photoId, isBundle: true });
    toast.success("Marked as the bundle shot — it now leads the group");
  }

  function toggleUnsure(item: ShootItem) {
    const unsure = !item.groupUnsure;
    updateShootItem(item.id, {
      groupUnsure: unsure,
      groupConfidence: unsure ? "low" : "high",
      workStatus: unsure ? "needs-call" : "not-started",
    });
    if (unsure) toast.success("Flagged — this one stays in “Needs your call” until you decide");
  }

  function deleteBatch(batch: ShootBatch) {
    setBatches((prev) => prev.filter((b) => b.id !== batch.id));
    setShootItems((prev) => prev.filter((i) => i.batchId !== batch.id));
    if (activeBatchId === batch.id) setActiveBatchId(null);
    toast.success("Batch deleted");
  }

  /** Bulk upload into the batch AND the Photo Library (the library is
   *  where photos live; the batch is where the work happens). */
  async function handleBatchFiles(files: FileList | null) {
    if (!files || files.length === 0 || !activeBatch) return;
    const list = Array.from(files);
    setUploading(true);
    setUploadProgress({ done: 0, total: list.length });
    const added: LibraryPhoto[] = [];
    for (const file of list) {
      const resized = await resizeImageFile(file);
      if (isSupabaseConfigured) {
        const uploaded = await uploadPhotoToSupabase("library", resized, `shoot/${activeBatch.id}`);
        if (uploaded) {
          const supabase = getSupabase();
          const id = newLibraryId();
          const { error } = await supabase!.from("library_photos").insert({
            id,
            url: uploaded.url,
            path: uploaded.path,
            created_at: new Date().toISOString(),
          });
          if (!error) added.push({ id, url: uploaded.url, path: uploaded.path, createdAt: new Date().toISOString() });
        }
      } else {
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.readAsDataURL(resized);
        });
        added.push({ id: newLibraryId(), url: dataUrl, path: "", createdAt: new Date().toISOString() });
      }
      setUploadProgress((p) => ({ ...p, done: p.done + 1 }));
    }
    setUploading(false);
    if (added.length > 0) {
      onLibraryChange([...added, ...library]);
      updateBatch(activeBatch.id, { photoIds: [...activeBatch.photoIds, ...added.map((p) => p.id)] });
      if (uploadAsBundle) {
        // Explicit bundle flag overrides the auto-grouping guess: one lot,
        // one price, one listing. First photo is the anchor (bundle) shot.
        const bundle = emptyShootItem(activeBatch.id, added.map((p) => p.id));
        bundle.isBundle = true;
        bundle.anchorPhotoId = added[0].id;
        bundle.groupConfidence = "high";
        bundle.groupNote = "Bundle lot — marked at upload";
        setShootItems((prev) => [...prev, bundle]);
        logToBatch(activeBatch.id, `You marked ${added.length} photos as one bundle lot`, "you");
        toast.success(`${added.length} photos uploaded as one bundle lot`);
      } else {
        // Auto-group: one photo = one item to start. Grouping is fixed next.
        const newItems = added.map((p) => emptyShootItem(activeBatch.id, [p.id]));
        setShootItems((prev) => [...prev, ...newItems]);
        toast.success(`${added.length} photo${added.length === 1 ? "" : "s"} uploaded — ${added.length} draft item${added.length === 1 ? "" : "s"} created`);
      }
    } else {
      toast.error("No photos uploaded — check your connection and try again");
    }
  }

  /* ---------- grouping ---------- */

  /** Photos in this batch not currently in any shoot item. */
  const unassignedIds = useMemo(() => {
    if (!activeBatch) return [];
    const assigned = new Set(batchItems.flatMap((i) => i.photoIds));
    return activeBatch.photoIds.filter((id) => !assigned.has(id));
  }, [activeBatch, batchItems]);

  function splitItem(item: ShootItem, atIndex: number) {
    if (atIndex <= 0 || atIndex >= item.photoIds.length) return;
    const first = item.photoIds.slice(0, atIndex);
    const second = item.photoIds.slice(atIndex);
    const extra = emptyShootItem(item.batchId, second);
    updateShootItem(item.id, { photoIds: first });
    setShootItems((prev) => [...prev, extra]);
    toast.success("Split into two items");
  }

  function mergeItem(item: ShootItem) {
    const idx = batchItems.findIndex((i) => i.id === item.id);
    const next = batchItems[idx + 1];
    if (!next) return;
    updateShootItem(item.id, { photoIds: [...item.photoIds, ...next.photoIds] });
    setShootItems((prev) => prev.filter((i) => i.id !== next.id));
    toast.success("Merged with the next item");
  }

  function movePhoto(item: ShootItem, photoId: string, dir: -1 | 1 | "first" | "unassign") {
    const photos = [...item.photoIds];
    const idx = photos.indexOf(photoId);
    if (idx < 0) return;
    if (dir === "unassign") {
      photos.splice(idx, 1);
      updateShootItem(item.id, { photoIds: photos });
      return;
    }
    if (dir === "first") {
      photos.splice(idx, 1);
      photos.unshift(photoId);
    } else {
      const target = idx + dir;
      if (target < 0 || target >= photos.length) return;
      [photos[idx], photos[target]] = [photos[target], photos[idx]];
    }
    updateShootItem(item.id, { photoIds: photos });
  }

  function assignPhoto(itemId: string, photoId: string) {
    updateShootItem(itemId, { photoIds: [...(batchItems.find((i) => i.id === itemId)?.photoIds ?? []), photoId] });
  }

  function deleteShootItem(item: ShootItem) {
    setShootItems((prev) => prev.filter((i) => i.id !== item.id));
    if (selectedItemId === item.id) setSelectedItemId(null);
    toast.success("Draft item removed (photos stay in the library)");
  }

  /* ---------- keyboard shortcuts ---------- */

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "?" && !e.metaKey && !e.ctrlKey) {
        setShowShortcuts(true);
        return;
      }
      if ((e.key === "j" || e.key === "k") && (stage === "identify" || stage === "review" || stage === "price")) {
        const target = e.target as HTMLElement | null;
        if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) return;
        const idx = batchItems.findIndex((i) => i.id === selectedItemId);
        const next = e.key === "j" ? Math.min(batchItems.length - 1, idx + 1) : Math.max(0, idx - 1);
        if (batchItems[next]) setSelectedItemId(batchItems[next].id);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stage, batchItems, selectedItemId]);

  /* ---------- render ---------- */

  if (!activeBatch) {
    return (
      <section className="mt-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">Shoot flow</h2>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">
              Shoot a batch, upload it once, then work it through — group, identify, price, review, publish.
              Nothing goes live without you approving it. The Photo Library is just where the photos live.
            </p>
          </div>
          <Button
            onClick={() => {
              setSetupDraft(emptyShootBatch());
              setShowSetup(true);
            }}
          >
            <Plus /> New shoot batch
          </Button>
        </div>

        {batches.length === 0 ? (
          <Card className="mt-6 border-dashed">
            <CardContent className="py-10 text-center">
              <Camera className="mx-auto size-8 text-muted-foreground" />
              <p className="mt-3 font-medium">No shoot batches yet</p>
              <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
                Start a batch on shoot day — name it, upload the photos, and work the queue. One batch is about
                50 items / 200 photos; start a second batch if you shoot more.
              </p>
              <Button
                className="mt-4"
                onClick={() => {
                  setSetupDraft(emptyShootBatch());
                  setShowSetup(true);
                }}
              >
                <Plus /> Start your first batch
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {batches.map((b) => {
              const p = batchProgress(b.id, shootItems);
              return (
                <Card key={b.id} className="flex flex-col">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">{b.name}</CardTitle>
                    <CardDescription>
                      {b.shootDate} · {p.total} item{p.total === 1 ? "" : "s"} · {p.approved} approved
                    </CardDescription>
                    <div className="mt-2">
                      <Badge variant={b.status === "ready" ? "default" : b.status === "done" ? "default" : "secondary"}>
                        {BATCH_STATUS_LABEL[b.status]}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="flex flex-1 flex-col gap-3">
                    <Progress value={p.total ? (p.approved / p.total) * 100 : 0} className="h-2" />
                    <div className="mt-auto flex gap-2">
                      <Button size="sm" onClick={() => openBatch(b)}>
                        Open batch <ArrowRight />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => deleteBatch(b)} aria-label={`Delete batch ${b.name}`}>
                        <Trash2 />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        <Dialog open={showSetup} onOpenChange={setShowSetup}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>New shoot batch</DialogTitle>
              <DialogDescription>
                Thirty seconds, once per shoot day. Defaults carry into every item in the batch — change them
                per item later.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-2">
              <div className="grid gap-2">
                <Label htmlFor="batch-name">Batch name</Label>
                <Input
                  id="batch-name"
                  value={setupDraft.name}
                  onChange={(e) => setSetupDraft({ ...setupDraft, name: e.target.value })}
                  placeholder={`Tubs — ${setupDraft.shootDate}`}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="batch-date">Shoot date</Label>
                <Input
                  id="batch-date"
                  type="date"
                  value={setupDraft.shootDate}
                  onChange={(e) => setSetupDraft({ ...setupDraft, shootDate: e.target.value })}
                />
              </div>
              <p className="text-sm text-muted-foreground">
                Platforms for this batch: eBay, Facebook Marketplace, Depop and Vinted. You choose per item
                which ones it goes to at the Publish stage.
              </p>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowSetup(false)}>
                Cancel
              </Button>
              <Button onClick={createBatch}>Start shooting</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </section>
    );
  }

  const stageIdx = stageIndex(stage);
  const stageCounts: (number | null)[] = [
    null,
    activeBatch.photoIds.length,
    batchItems.length,
    batchItems.filter((i) => i.title.trim()).length,
    batchItems.filter((i) => i.price > 0).length,
    batchItems.filter((i) => i.approved).length,
    progress?.published ?? 0,
  ];

  return (
    <section className="mt-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => setActiveBatchId(null)}>
          <ArrowLeft /> All batches
        </Button>
        <div className="min-w-0">
          <h2 className="truncate text-xl font-semibold tracking-tight">{activeBatch.name}</h2>
          <p className="text-sm text-muted-foreground">
            {activeBatch.shootDate} · {progress?.total ?? 0} items · {progress?.approved ?? 0} approved ·{" "}
            {progress?.published ?? 0} published
          </p>
        </div>
        <div className="ml-auto flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setShowShortcuts(true)}>
            <Keyboard /> Shortcuts
          </Button>
        </div>
      </div>

      {/* ---------- Handover + visible status ---------- */}
      {activeBatch.status === "draft" ? (
        <Card className="mt-4 border-primary/40">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">What you still need to do</CardTitle>
            <CardDescription>
              Then one tap hands the batch to Nice Agent — identifying, cleaning photos, pricing and writing
              listings are all mine after that.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2">
            {handoverChecklist(activeBatch, batchItems).map((c) => (
              <p key={c.id} className="flex items-start gap-2 text-sm">
                {c.done ? (
                  <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                ) : (
                  <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />
                )}
                <span className={cn(c.done ? "text-muted-foreground" : "font-medium")}>{c.label}</span>
              </p>
            ))}
            <div className="mt-2">
              <Button disabled={!canHandOver(activeBatch, batchItems)} onClick={() => setShowHandover(true)}>
                <Handshake /> Hand over to Nice Agent
              </Button>
              {!canHandOver(activeBatch, batchItems) && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Finish the checklist above and this lights up.
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="mt-4">
          <CardContent className="grid gap-3 px-4 pt-4 pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={activeBatch.status === "ready" ? "default" : "secondary"}>
                {BATCH_STATUS_LABEL[activeBatch.status]}
              </Badge>
              {activeBatch.handedOverAt && (
                <span className="text-xs text-muted-foreground">
                  Handed over {new Date(activeBatch.handedOverAt).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                </span>
              )}
              {activeBatch.status === "ready" && (
                <Button size="sm" onClick={() => setStageFor("review")}>
                  Review queue <ArrowRight />
                </Button>
              )}
            </div>
            <Stepper
              steps={BATCH_STATUS_STEPS.map((s) => ({ id: s, label: BATCH_STATUS_LABEL[s].split(" — ")[0] }))}
              current={BATCH_STATUS_STEPS.indexOf(activeBatch.status)}
              done={BATCH_STATUS_STEPS.slice(0, BATCH_STATUS_STEPS.indexOf(activeBatch.status)).map((_, i) => i)}
            />
          </CardContent>
        </Card>
      )}

      {/* ---------- Activity timeline ---------- */}
      {activeBatch.log.length > 0 && (
        <Card className="mt-4">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">What has happened</CardTitle>
            <CardDescription>So you never have to ask “where is this up to?”</CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="grid gap-2">
              {[...activeBatch.log].slice(-8).reverse().map((entry) => (
                <li key={entry.id} className="flex items-start gap-2 text-sm">
                  <Badge variant={entry.actor === "nice-agent" ? "default" : "secondary"} className="mt-0.5 shrink-0">
                    {entry.actor === "nice-agent" ? "Nice Agent" : entry.actor === "you" ? "You" : "System"}
                  </Badge>
                  <span className="min-w-0">
                    {entry.text}
                    <span className="block text-xs text-muted-foreground">
                      {new Date(entry.at).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      )}

      <div className="mt-4">
        <Stepper
          steps={SHOOT_STAGES.map((s, i) => ({ ...s, count: stageCounts[i] }))}
          current={stageIdx}
          done={STAGE_IDS.slice(0, stageIdx).map((_, i) => i)}
          onStep={(i) => setStageFor(STAGE_IDS[i])}
        />
      </div>

      {/* ---------- Stage 1: Upload ---------- */}
      {stage === "setup" || stage === "upload" ? (
        <Card className="mt-4">
          <CardHeader>
            <CardTitle className="text-base">Upload photos</CardTitle>
            <CardDescription>
              Bulk-upload the whole shoot — drag a folder or pick from your camera roll. Photos are resized to
              1600px, saved to the Photo Library, and each one starts as its own draft item. Keep shooting in
              the same spot and light for the whole batch.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Alert>
              <Package className="size-4" />
              <AlertTitle>Shooting a bundle? Shoot it together first</AlertTitle>
              <AlertDescription>
                Photograph the whole bundle together, then each item consecutively — or write a note below
                (e.g. “photos 12–18 are one bundle”). Bundles and lookalike items are the easiest grouping
                mistakes to make, and a note here stops them.
              </AlertDescription>
            </Alert>
            <div className="grid gap-2">
              <Label htmlFor="batch-note">Shoot note (optional, one line)</Label>
              <Input
                id="batch-note"
                value={activeBatch.batchNote}
                onChange={(e) => updateBatch(activeBatch.id, { batchNote: e.target.value })}
                placeholder="e.g. Photos 12–18 are one bundle · the two red cars are different castings"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="shoot-upload">Add photos to this batch</Label>
              <label className="flex cursor-pointer items-start gap-2 rounded-lg border p-3 text-sm">
                <input
                  type="checkbox"
                  checked={uploadAsBundle}
                  onChange={(e) => setUploadAsBundle(e.target.checked)}
                  className="mt-0.5 size-4 accent-primary"
                />
                <span>
                  <span className="font-medium">These photos are one bundle lot</span>
                  <span className="block text-xs text-muted-foreground">
                    Opt-in, for this upload only. All photos become one lot — one price, one listing, first
                    photo as the bundle shot. Leave it off and each photo starts as its own item.
                  </span>
                </span>
              </label>
              <Input
                ref={fileRef}
                id="shoot-upload"
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => {
                  void handleBatchFiles(e.target.files);
                  e.target.value = "";
                }}
              />
              {uploading && (
                <div className="grid gap-1">
                  <Progress value={uploadProgress.total ? (uploadProgress.done / uploadProgress.total) * 100 : 0} />
                  <p className="text-sm text-muted-foreground tabular-nums">
                    Uploading {uploadProgress.done} / {uploadProgress.total}…
                  </p>
                </div>
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              {activeBatch.photoIds.length} photo{activeBatch.photoIds.length === 1 ? "" : "s"} in this batch ·{" "}
              {batchItems.length} draft item{batchItems.length === 1 ? "" : "s"} so far
            </p>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-8">
              {activeBatch.photoIds.map((id) => {
                const p = photoById.get(id);
                if (!p) return null;
                return (
                  <span key={id} className="relative overflow-hidden rounded-lg border">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.url} alt="Batch photo" loading="lazy" className="aspect-square w-full object-cover" />
                  </span>
                );
              })}
            </div>
            {activeBatch.photoIds.length === 0 && !uploading && (
              <p className="text-sm text-muted-foreground">
                No photos yet. Tip: photograph a blank page (or leave a pause) between items — it makes
                grouping much easier.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button disabled={activeBatch.photoIds.length === 0} onClick={() => setStageFor("group")}>
                Continue to grouping <ArrowRight />
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* ---------- Stage 2: Group ---------- */}
      {stage === "group" ? (
        <div className="mt-4 grid gap-4">
          <Alert>
            <Images className="size-4" />
            <AlertTitle>Fix the groups before anything else</AlertTitle>
            <AlertDescription>
              One group = one item. A wrong group poisons the identity, title and price downstream, so this is
              the highest-leverage correction in the whole flow. Split, merge, or move photos — then confirm
              the count before identifying.
            </AlertDescription>
          </Alert>
          {unassignedIds.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Unassigned photos ({unassignedIds.length})</CardTitle>
                <CardDescription>Photos not in any item yet — assign them below, or bundle them into one lot.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3">
                <div className="flex flex-wrap gap-2">
                  {unassignedIds.map((id) => {
                    const p = photoById.get(id);
                    if (!p) return null;
                    return (
                      <span key={id} className="relative w-20 overflow-hidden rounded-lg border">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.url} alt="Unassigned photo" className="aspect-square w-full object-cover" />
                      </span>
                    );
                  })}
                </div>
                <div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const bundle = emptyShootItem(activeBatch.id, unassignedIds);
                      bundle.isBundle = true;
                      bundle.anchorPhotoId = unassignedIds[0];
                      bundle.groupConfidence = "high";
                      bundle.groupNote = "Bundle lot — made from unassigned photos";
                      setShootItems((prev) => [...prev, bundle]);
                      logToBatch(activeBatch.id, `You bundled ${unassignedIds.length} unassigned photos into one lot`, "you");
                      toast.success("Unassigned photos bundled into one lot");
                    }}
                  >
                    <Package /> Bundle all unassigned into one lot
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {batchItems.map((item, idx) => (
              <Card
                key={item.id}
                className={cn(
                  item.isBundle && "border-primary/60 bg-primary/[0.03]",
                  item.groupUnsure && "border-amber-500/60",
                )}
              >
                <CardContent className="grid gap-2 px-4 pt-4 pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="text-sm font-semibold">Item {idx + 1}</span>
                    <span className="flex flex-wrap gap-1">
                      {item.isBundle && (
                        <Badge className="gap-1">
                          <Package className="size-3" /> Bundle lot
                        </Badge>
                      )}
                      {item.groupUnsure ? (
                        <Badge variant="destructive">Needs your call</Badge>
                      ) : (
                        <Badge variant="outline">
                          {item.groupConfidence === "high" ? "Grouping sure" : item.groupConfidence === "low" ? "Grouping unsure" : "Grouping to check"}
                        </Badge>
                      )}
                      <Badge variant="secondary">
                        {item.photoIds.length} photo{item.photoIds.length === 1 ? "" : "s"}
                      </Badge>
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {item.photoIds.map((pid, pi) => {
                      const p = photoById.get(pid);
                      if (!p) return null;
                      return (
                        <span key={pid} className="relative w-16 overflow-hidden rounded-md border">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={p.url} alt={`Photo ${pi + 1}`} className="aspect-square w-full object-cover" />
                          {pi === 0 && (
                            <Badge className="absolute top-0.5 left-0.5 px-1 py-0 text-[10px]">Hero</Badge>
                          )}
                          {pid === item.anchorPhotoId && (
                            <Badge variant="secondary" className="absolute bottom-0.5 left-0.5 px-1 py-0 text-[10px]">
                              Bundle shot
                            </Badge>
                          )}
                          <Button
                            size="icon-sm"
                            variant="secondary"
                            className="absolute top-0.5 right-0.5 size-5"
                            onClick={() => markAnchor(item, pid)}
                            title="Mark as the bundle shot (whole lot together, first)"
                            aria-label="Mark as bundle shot"
                          >
                            <Package className="size-3" />
                          </Button>
                        </span>
                      );
                    })}
                  </div>
                  {item.isBundle && (
                    <p className="text-xs text-muted-foreground">
                      Bundle lot — one price, one listing, photos in order, bundle shot first.
                    </p>
                  )}
                  {item.groupNote && <p className="text-xs text-muted-foreground">{item.groupNote}</p>}
                  <div className="flex flex-wrap gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => movePhoto(item, item.photoIds[0], "first")} disabled={item.photoIds.length < 2}>
                      Hero first
                    </Button>
                    <Select
                      onValueChange={(v) => {
                        const at = Number(v);
                        if (!Number.isNaN(at)) splitItem(item, at);
                      }}
                    >
                      <SelectTrigger className="w-[130px]" aria-label="Split this item">
                        <Scissors className="size-4" />
                        <SelectValue placeholder="Split…" />
                      </SelectTrigger>
                      <SelectContent>
                        {item.photoIds.slice(1).map((_, i) => (
                          <SelectItem key={i} value={String(i + 1)}>
                            Split after photo {i + 1}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button size="sm" variant="outline" onClick={() => mergeItem(item)} disabled={idx >= batchItems.length - 1}>
                      <Merge /> Merge next
                    </Button>
                    <Button
                      size="sm"
                      variant={item.isBundle ? "default" : "outline"}
                      onClick={() => {
                        const next = !item.isBundle;
                        updateShootItem(item.id, {
                          isBundle: next,
                          anchorPhotoId: next ? (item.anchorPhotoId || item.photoIds[0] || "") : item.anchorPhotoId,
                          groupConfidence: next ? "high" : item.groupConfidence,
                        });
                        toast.success(next ? "Marked as one bundle lot — one price, one listing" : "Bundle flag removed — back to a single item");
                      }}
                      title="Mark this group as one bundle lot (one price, one listing)"
                    >
                      <Package /> {item.isBundle ? "Bundle lot ✓" : "Make bundle"}
                    </Button>
                    <Button
                      size="sm"
                      variant={item.groupUnsure ? "destructive" : "outline"}
                      onClick={() => toggleUnsure(item)}
                      title="Flag this group as unsure — it stays in “Needs your call” until you decide"
                    >
                      <Flag /> {item.groupUnsure ? "Needs your call" : "Not sure"}
                    </Button>
                    <Select onValueChange={(pid) => assignPhoto(item.id, String(pid))} disabled={unassignedIds.length === 0}>
                      <SelectTrigger className="w-[150px]" aria-label="Add an unassigned photo">
                        <SelectValue placeholder="Add photo…" />
                      </SelectTrigger>
                      <SelectContent>
                        {unassignedIds.map((id, i) => (
                          <SelectItem key={id} value={id}>
                            Unassigned photo {i + 1}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button size="sm" variant="ghost" onClick={() => deleteShootItem(item)} aria-label="Remove draft item">
                      <Trash2 />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => setStageFor("upload")}>
              <ChevronLeft /> Back to upload
            </Button>
            {!activeBatch.groupsConfirmed ? (
              <Button disabled={batchItems.length === 0} onClick={confirmGroups}>
                <Check /> Confirm groups look right
              </Button>
            ) : (
              <Button disabled={!canHandOver(activeBatch, batchItems)} onClick={() => setShowHandover(true)}>
                <Handshake /> Hand over to Nice Agent
              </Button>
            )}
            <span className="text-xs text-muted-foreground">
              {activeBatch.groupsConfirmed
                ? "Identifying, pricing and writing listings are Nice Agent's job after handover."
                : "Confirm the groups, then hand over — you don't fill in item details."}
            </span>
          </div>
        </div>
      ) : null}

      {/* ---------- Stages 3–5: Identify / Price / Review ---------- */}
      {(stage === "identify" || stage === "price" || stage === "review") && (
        <ShootItemWork
          batch={activeBatch}
          items={batchItems}
          library={library}
          photoById={photoById}
          stage={stage}
          selectedId={selectedItemId}
          onSelect={setSelectedItemId}
          onUpdate={updateShootItem}
          onStage={setStageFor}
          saveItem={saveItem}
          onBatchUpdate={(patch) => updateBatch(activeBatch.id, patch)}
          onLog={(text, actor) => logToBatch(activeBatch.id, text, actor)}
          onSplit={splitItem}
          onMerge={mergeItem}
        />
      )}

      {/* ---------- Stage 6: Publish / Export ---------- */}
      {stage === "publish" && (
        <ShootPublish
          batch={activeBatch}
          items={batchItems}
          library={library}
          photoById={photoById}
          stockItems={items}
          onUpdate={updateShootItem}
          onStage={setStageFor}
          onSendEbayDraft={onSendEbayDraft}
          onPublishEbay={onPublishEbay}
          patchItem={patchItem}
          onLog={(text, actor) => logToBatch(activeBatch.id, text, actor)}
          onBatchUpdate={(patch) => updateBatch(activeBatch.id, patch)}
        />
      )}

      <Dialog open={showHandover} onOpenChange={setShowHandover}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hand over to Nice Agent?</DialogTitle>
            <DialogDescription>
              Nice Agent will identify each item, clean the photos, price from sold comps and write the
              listings for all four platforms. You do nothing until the batch is ready for your review — the
              status and activity log will show what has been done.
            </DialogDescription>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {batchItems.length} item{batchItems.length === 1 ? "" : "s"} in this batch
            {batchItems.filter((i) => i.isBundle).length > 0 &&
              `, including ${batchItems.filter((i) => i.isBundle).length} bundle lot${batchItems.filter((i) => i.isBundle).length === 1 ? "" : "s"}`}
            . Nothing is published by handing over.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowHandover(false)}>
              Not yet
            </Button>
            <Button onClick={handOver}>
              <Handshake /> Hand over
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showShortcuts} onOpenChange={setShowShortcuts}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Keyboard shortcuts</DialogTitle>
            <DialogDescription>For working a long queue without touching the mouse.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2 text-sm">
            <p><kbd className="rounded border px-1.5 py-0.5 font-mono text-xs">J</kbd> / <kbd className="rounded border px-1.5 py-0.5 font-mono text-xs">K</kbd> — next / previous item</p>
            <p><kbd className="rounded border px-1.5 py-0.5 font-mono text-xs">?</kbd> — this help</p>
          </div>
          <DialogFooter>
            <Button onClick={() => setShowShortcuts(false)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
