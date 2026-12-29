"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  ChevronLeft,
  ClipboardCopy,
  Flag,
  Handshake,
  Keyboard,
  Merge,
  Move,
  Package,
  Plus,
  Scissors,
  Trash2,
  TriangleAlert,
  Undo2,
  Wand2,
} from "lucide-react";
import { cn } from "@/lib/utils";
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
import { Textarea } from "@/components/ui/textarea";
import { Stepper } from "@/components/ui/stepper";
import { PhotoDropzone } from "@/components/photo-dropzone";
import { getSupabase, isSupabaseConfigured, uploadPhotoToSupabase } from "@/lib/supabase";
import { resizeImageFile } from "@/lib/images";
import { newLibraryId, type Item, type LibraryPhoto } from "@/lib/types";
import {
  BATCH_STATUS_LABEL,
  applyAiDraft,
  batchProgress,
  canHandOver,
  copyText,
  emptyShootBatch,
  emptyShootItem,
  handoverChecklist,
  loadBatches,
  loadBatchesFromSupabase,
  loadShootItems,
  loadShootItemsFromSupabase,
  migrateLocalShootToSupabase,
  newActivity,
  parseAiDrafts,
  saveBatches,
  saveShootItems,
  syncShootToSupabase,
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
  /** Routing (#9): batch + stage live in the hash, owned by the page. */
  routeBatchId: string | null;
  routeStage: ShootStageId;
  onRoute: (batchId: string | null, stage: ShootStageId, replace?: boolean) => void;
  /** Header/Home/Stock "New shoot" (#10): create + land on Upload in one tap. */
  pendingNewShoot: boolean;
  onPendingNewShootConsumed: () => void;
}


export function ShootFlow(props: ShootFlowProps) {
  const { items, library, onLibraryChange, saveItem, routeBatchId, routeStage, onRoute, pendingNewShoot, onPendingNewShootConsumed } = props;
  // Shoot state lives in Supabase whenever it is configured (see
  // lib/shoot.ts) and starts empty until the first load lands — never
  // seeded from localStorage, or an empty state could overwrite the
  // Supabase rows before the load finishes.
  const [batches, setBatches] = useState<ShootBatch[]>([]);
  const [shootItems, setShootItems] = useState<ShootItem[]>([]);
  const [shootLoaded, setShootLoaded] = useState(false);
  const [shootStore, setShootStore] = useState<"supabase" | "local">("local");
  const didLoadShoot = useRef(false);
  const shootSyncFailed = useRef(false);
  const [activeBatchId, setActiveBatchId] = useState<string | null>(null);
  const [stage, setStage] = useState<ShootStageId>("setup");
  const [deleteBatchFor, setDeleteBatchFor] = useState<ShootBatch | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState({ done: 0, total: 0 });
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showHandover, setShowHandover] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState("");
  const [importError, setImportError] = useState("");

  // Load shoot state once. Supabase first; on first load with Supabase
  // available, any batches/items still in this device's localStorage are
  // uploaded once (keyed by id, newer wins) and the keys cleared.
  // When Supabase is not configured — or the shoot tables do not exist
  // yet — localStorage is the store for this session and nothing is lost.
  useEffect(() => {
    if (didLoadShoot.current) return;
    didLoadShoot.current = true;
    async function loadShoot() {
      if (!isSupabaseConfigured) {
        setBatches(loadBatches());
        setShootItems(loadShootItems());
        setShootStore("local");
        setShootLoaded(true);
        return;
      }
      const [remoteBatches, remoteItems] = await Promise.all([
        loadBatchesFromSupabase(),
        loadShootItemsFromSupabase(),
      ]);
      if (remoteBatches === null || remoteItems === null) {
        // Tables not created yet (re-run supabase/schema.sql) or the
        // read failed: stay on this device's saved batches for now.
        toast.error("Shoot tables not found in Supabase — re-run supabase/schema.sql, then reload. Using this device's saved batches for now.");
        setBatches(loadBatches());
        setShootItems(loadShootItems());
        setShootStore("local");
        setShootLoaded(true);
        return;
      }
      const localBatches = loadBatches();
      const localItems = loadShootItems();
      const migrated = await migrateLocalShootToSupabase(
        localBatches,
        localItems,
        remoteBatches,
        remoteItems,
      );
      const mergedBatches = [
        ...remoteBatches.filter((b) => !migrated.batches.some((u) => u.id === b.id)),
        ...migrated.batches,
      ];
      const mergedItems = [
        ...remoteItems.filter((i) => !migrated.items.some((u) => u.id === i.id)),
        ...migrated.items,
      ];
      setBatches(mergedBatches);
      setShootItems(mergedItems);
      setShootStore("supabase");
      setShootLoaded(true);
      if (migrated.batches.length > 0 || migrated.items.length > 0) {
        toast.success(
          `Moved ${migrated.batches.length} batch${migrated.batches.length === 1 ? "" : "es"} and ${migrated.items.length} item${migrated.items.length === 1 ? "" : "s"} from this device into Supabase`,
        );
      }
      if (migrated.orphanItems.length > 0) {
        toast.error(
          `${migrated.orphanItems.length} item${migrated.orphanItems.length === 1 ? "" : "s"} could not be moved (their batch is missing) — they stay saved on this device`,
        );
      }
    }
    void loadShoot();
  }, []);

  // Persist shoot state. Supabase when configured (debounced full sync),
  // localStorage otherwise. Gated on shootLoaded so the empty initial
  // state never overwrites anything. A failed Supabase sync also writes
  // a localStorage backup, so the next load can recover it.
  useEffect(() => {
    if (!shootLoaded) return;
    if (shootStore === "local") {
      saveBatches(batches);
      saveShootItems(shootItems);
      return;
    }
    const timer = setTimeout(() => {
      void syncShootToSupabase(batches, shootItems).then((ok) => {
        if (!ok) {
          saveBatches(batches);
          saveShootItems(shootItems);
          if (!shootSyncFailed.current) {
            shootSyncFailed.current = true;
            toast.error("Could not save shoot changes to Supabase — kept a copy on this device, will retry on reload.");
          }
        } else {
          shootSyncFailed.current = false;
        }
      });
    }, 600);
    return () => clearTimeout(timer);
  }, [batches, shootItems, shootLoaded, shootStore]);

  /** Write the given state to Supabase immediately (handover / take-back):
   *  the debounced sync above must not be the thing standing between
   *  "Hand over" and the batch being queued in Supabase. */
  const persistShootNow = useCallback(
    (nextBatches: ShootBatch[], nextItems: ShootItem[]) => {
      if (!shootLoaded || shootStore !== "supabase") return;
      void syncShootToSupabase(nextBatches, nextItems).then((ok) => {
        if (!ok) {
          saveBatches(nextBatches);
          saveShootItems(nextItems);
          toast.error("Handover saved on this device, but Supabase did not confirm it — check the connection and hand over again.");
        }
      });
    },
    [shootLoaded, shootStore],
  );

  const activeBatch = batches.find((b) => b.id === activeBatchId) || null;

  // Hash -> state (#9). A bad batch id falls back to the batch list,
  // never a blank screen; draft batches can't deep-link past Bundle.
  useEffect(() => {
    if (!shootLoaded) return;
    if (!routeBatchId) {
      if (activeBatchId) setActiveBatchId(null);
      return;
    }
    const batch = batches.find((b) => b.id === routeBatchId);
    if (!batch) {
      onRoute(null, "upload", true);
      return;
    }
    if (activeBatchId !== batch.id) setActiveBatchId(batch.id);
    const landed =
      batch.status === "draft" &&
      (routeStage === "identify" || routeStage === "price" || routeStage === "review" || routeStage === "publish")
        ? "group"
        : routeStage;
    if (stage !== landed) setStage(landed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shootLoaded, routeBatchId, routeStage, batches.length]);

  // One-tap New shoot from header/Home/Stock (#10).
  useEffect(() => {
    if (!shootLoaded || !pendingNewShoot) return;
    onPendingNewShootConsumed();
    const batch = emptyShootBatch();
    setBatches((prev) => [batch, ...prev]);
    setActiveBatchId(batch.id);
    setStage("upload");
    setSelectedItemId(null);
    onRoute(batch.id, "upload");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shootLoaded, pendingNewShoot]);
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
      // While the batch is with Nice Agent there is nowhere to go — the
      // waiting screen is the whole view until it is ready for review.
      if (activeBatch && (activeBatch.status === "queued" || activeBatch.status === "in-progress")) {
        toast.info("Nice Agent has this batch — take it back to make changes.");
        return;
      }
      // Identify / Price / Review / Publish are Nice Agent's work after
      // handover, then Mitch's review — never Mitch's job before handover.
      // Before handover he only ever needs Setup, Upload and Bundle.
      if (
        activeBatch &&
        activeBatch.status === "draft" &&
        (next === "identify" || next === "price" || next === "review" || next === "publish")
      ) {
        toast.info("Hand over first.");
        return;
      }
      setStage(next);
      if (activeBatchId) {
        updateBatch(activeBatchId, { stage: next });
        onRoute(activeBatchId, next);
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [activeBatch, activeBatchId, updateBatch],
  );

  function openBatch(batch: ShootBatch) {
    setActiveBatchId(batch.id);
    // A draft batch must never reopen inside Identify/Price/Review — those
    // stages are post-handover only. Land back in Bundle instead.
    const saved = batch.stage || "upload";
    const landed =
      batch.status === "draft" &&
      (saved === "identify" || saved === "price" || saved === "review" || saved === "publish")
        ? "group"
        : saved;
    setStage(landed);
    setSelectedItemId(null);
    onRoute(batch.id, landed);
  }

  /** One tap, defaults filled, land on Upload (#10). Name/date stay
   *  editable on the Upload screen — no setup form up front. */
  function createBatch() {
    const batch = emptyShootBatch();
    setBatches((prev) => [batch, ...prev]);
    setActiveBatchId(batch.id);
    setStage("upload");
    setSelectedItemId(null);
    onRoute(batch.id, "upload");
  }

  /** Any bundle mutation invalidates the confirmation (#6). */
  function invalidateGroups() {
    if (activeBatch?.groupsConfirmed) updateBatch(activeBatch.id, { groupsConfirmed: false });
  }

  function logToBatch(batchId: string, text: string, actor: "you" | "nice-agent" | "system") {
    setBatches((prev) =>
      prev.map((b) => (b.id === batchId ? { ...b, log: [...b.log, newActivity(actor, text)] } : b)),
    );
  }

  /** The one explicit handover action. After this, the batch is in Nice
   *  Agent's queue — Mitch does nothing until it is ready for review.
   *  Status "queued" is written to Supabase immediately (not just on the
   *  debounced sync), so Nice Agent can pick it up straight away. */
  function handOver() {
    if (!activeBatch) return;
    const count = batchItems.length;
    const nextBatches = batches.map((b) =>
      b.id === activeBatch.id
        ? { ...b, status: "queued" as const, handedOverAt: new Date().toISOString(), stage: "identify" as const, updatedAt: new Date().toISOString() }
        : b,
    );
    const nextItems = shootItems.map((i) =>
      i.batchId === activeBatch.id ? { ...i, workStatus: "queued" as const, updatedAt: new Date().toISOString() } : i,
    );
    setBatches(nextBatches);
    setShootItems(nextItems);
    persistShootNow(nextBatches, nextItems);
    logToBatch(activeBatch.id, `You handed over ${count} item${count === 1 ? "" : "s"} — Nice Agent will identify, clean photos, price and write listings`, "you");
    setShowHandover(false);
    setStage("identify");
    onRoute(activeBatch.id, "identify");
    toast.success("Handed over — Nice Agent has the batch. Nothing for you to do until it's ready for review.");
  }

  /** Take the batch back while it is with Nice Agent. Status change only:
   *  nothing is deleted, the bundling confirmation and items stay as they
   *  are, and it can be handed over again exactly as before. Written to
   *  Supabase immediately, like the handover. */
  function takeBack() {
    if (!activeBatch) return;
    const nextBatches = batches.map((b) =>
      b.id === activeBatch.id
        ? { ...b, status: "draft" as const, stage: "group" as const, updatedAt: new Date().toISOString() }
        : b,
    );
    setBatches(nextBatches);
    persistShootNow(nextBatches, shootItems);
    setStage("group");
    onRoute(activeBatch.id, "group");
    logToBatch(activeBatch.id, "You took the batch back", "you");
    toast.success("Batch is yours again — edit it, then hand it over when ready.");
  }

  /* ---------- The Muse loop, from the waiting screen ----------
   *  Importing Nice Agent's drafts is the only way a queued batch becomes
   *  "ready", so these two actions live on the waiting screen — with no
   *  item fields, comps or listing text visible. */
  function copySummaryForMuse() {
    if (!activeBatch) return;
    const lines = [
      `Nice Find shoot batch: ${activeBatch.name} (${activeBatch.shootDate})`,
      `Items: ${batchItems.length}. For each item, identify it from the photos, then return one JSON object per item with: shootItemId, title, category, eraBrand, condition, confidence (0-100), unsureAbout, alternatives [{label, note, confidence}], masterDescription, price, lowestAccept, comps [{label, price, source, condition, dateSold}].`,
      ``,
      ...batchItems.flatMap((it, i) => [
        `Item ${i + 1} — shootItemId: ${it.id}`,
        ...it.photoIds.map((pid, pi) => `  Photo ${pi + 1}: ${photoById.get(pid)?.url ?? "(missing)"}`),
      ]),
    ];
    void copyText(lines.join("\n")).then((ok) => {
      if (ok) toast.success("Batch summary copied — paste it to Nice Agent in chat");
      else toast.error("Could not copy — select the text manually");
    });
  }

  function importDrafts() {
    if (!activeBatch) return;
    const { drafts, error } = parseAiDrafts(importText);
    if (error) {
      setImportError(error);
      return;
    }
    let applied = 0;
    const nextItems = batchItems.map((it) => {
      const d = drafts.find((x) => x.shootItemId === it.id);
      if (!d) return it;
      applied += 1;
      return applyAiDraft(it, d);
    });
    nextItems.forEach((it) => updateShootItem(it.id, it));
    setImportError("");
    setShowImport(false);
    setImportText("");
    logToBatch(activeBatch.id, `Nice Agent's drafts imported for ${applied} item${applied === 1 ? "" : "s"} — ready for your review`, "nice-agent");
    toast.success(`${applied} AI draft${applied === 1 ? "" : "s"} imported`);
    if (applied > 0 && nextItems.every((it) => it.ai.source === "ai" && it.title.trim())) {
      updateBatch(activeBatch.id, { status: "ready", stage: "review" });
      setStage("review");
      onRoute(activeBatch.id, "review");
      logToBatch(activeBatch.id, "All items drafted — batch is ready for your review", "nice-agent");
    }
  }

  /** Confirm the bundling is right — the handover gate and the first
   *  review step. Confident bundles go to "high"; unsure ones stay flagged. */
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
    logToBatch(activeBatch.id, "You confirmed the bundling looks right", "you");
    toast.success("Bundling confirmed — ready to hand over");
  }

  /** Mark a photo as the anchor (bundle) shot: the whole bundle together,
   *  first. Individual close-ups after it clearly belong to that bundle. */
  function markAnchor(item: ShootItem, photoId: string) {
    invalidateGroups();
    const photos = [...item.photoIds];
    const idx = photos.indexOf(photoId);
    if (idx > 0) {
      photos.splice(idx, 1);
      photos.unshift(photoId);
    }
    updateShootItem(item.id, { photoIds: photos, anchorPhotoId: photoId, isBundle: true });
    toast.success("Marked as the bundle shot — it now leads the bundle");
  }

  function toggleUnsure(item: ShootItem) {
    invalidateGroups();
    const unsure = !item.groupUnsure;
    updateShootItem(item.id, {
      groupUnsure: unsure,
      groupConfidence: unsure ? "low" : "high",
      workStatus: unsure ? "needs-call" : "not-started",
    });
    if (unsure) toast.success("Flagged — this one stays in “Needs your call” until you decide");
  }

  function deleteBatch(batch: ShootBatch) {
    const batchSnapshot = batch;
    const itemsSnapshot = shootItems.filter((i) => i.batchId === batch.id);
    setBatches((prev) => prev.filter((b) => b.id !== batch.id));
    setShootItems((prev) => prev.filter((i) => i.batchId !== batch.id));
    if (activeBatchId === batch.id) {
      setActiveBatchId(null);
      onRoute(null, "upload");
    }
    setDeleteBatchFor(null);
    toast.success(`Batch “${batch.name}” deleted`, {
      duration: 10000,
      action: {
        label: "Undo",
        onClick: () => {
          setBatches((prev) => [batchSnapshot, ...prev.filter((b) => b.id !== batchSnapshot.id)]);
          setShootItems((prev) => [...prev, ...itemsSnapshot]);
        },
      },
    });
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
      invalidateGroups();
      onLibraryChange([...added, ...library]);
      updateBatch(activeBatch.id, { photoIds: [...activeBatch.photoIds, ...added.map((p) => p.id)] });
      // Upload always starts one photo = one item. Bundling happens in the
      // next step only.
      const newItems = added.map((p) => emptyShootItem(activeBatch.id, [p.id]));
      setShootItems((prev) => [...prev, ...newItems]);
      toast.success(`${added.length} photo${added.length === 1 ? "" : "s"} uploaded — ${added.length} draft item${added.length === 1 ? "" : "s"} created`);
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
    invalidateGroups();
    if (atIndex <= 0 || atIndex >= item.photoIds.length) return;
    const first = item.photoIds.slice(0, atIndex);
    const second = item.photoIds.slice(atIndex);
    const extra = emptyShootItem(item.batchId, second);
    updateShootItem(item.id, { photoIds: first });
    setShootItems((prev) => [...prev, extra]);
    toast.success("Split into two items");
  }

  /** Merge this item into any other item in the batch — not just the one
   *  directly below it. The other item's photos join this one, and the
   *  other item is removed. */
  function mergeItem(item: ShootItem, targetId: string) {
    invalidateGroups();
    const target = batchItems.find((i) => i.id === targetId);
    if (!target || target.id === item.id) return;
    const targetNo = batchItems.findIndex((i) => i.id === target.id) + 1;
    updateShootItem(item.id, { photoIds: [...item.photoIds, ...target.photoIds] });
    setShootItems((prev) => prev.filter((i) => i.id !== target.id));
    toast.success(`Merged with Item ${targetNo}`);
  }

  /** Move one photo from this item into any other item. If the photo was
   *  the item's only photo, the empty item is removed. */
  function movePhotoTo(item: ShootItem, photoId: string, targetId: string) {
    invalidateGroups();
    const target = batchItems.find((i) => i.id === targetId);
    if (!target || target.id === item.id || !item.photoIds.includes(photoId)) return;
    const targetNo = batchItems.findIndex((i) => i.id === target.id) + 1;
    setShootItems((prev) =>
      prev
        .map((i) => {
          if (i.id === item.id)
            return {
              ...i,
              photoIds: i.photoIds.filter((p) => p !== photoId),
              anchorPhotoId: i.anchorPhotoId === photoId ? "" : i.anchorPhotoId,
            };
          if (i.id === targetId) return { ...i, photoIds: [...i.photoIds, photoId] };
          return i;
        })
        .filter((i) => i.id !== item.id || i.photoIds.length > 0),
    );
    toast.success(`Photo moved to Item ${targetNo}`);
  }

  function movePhoto(item: ShootItem, photoId: string, dir: -1 | 1 | "first" | "unassign") {
    invalidateGroups();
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
    invalidateGroups();
    updateShootItem(itemId, { photoIds: [...(batchItems.find((i) => i.id === itemId)?.photoIds ?? []), photoId] });
  }

  function deleteShootItem(item: ShootItem) {
    invalidateGroups();
    setShootItems((prev) => prev.filter((i) => i.id !== item.id));
    if (selectedItemId === item.id) setSelectedItemId(null);
    toast.success("Draft item removed (photos stay in the library)", {
      duration: 10000,
      action: { label: "Undo", onClick: () => setShootItems((prev) => [...prev, item]) },
    });
  }

  /* ---------- keyboard shortcuts ---------- */

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const typing = e.target as HTMLElement | null;
      if (typing && (typing.tagName === "INPUT" || typing.tagName === "TEXTAREA" || typing.tagName === "SELECT" || typing.isContentEditable)) return;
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
    if (!shootLoaded) {
      return (
        <section className="mt-6">
          <Card className="border-dashed">
            <CardContent className="py-10 text-center">
              <p className="text-sm text-muted-foreground">Loading shoot batches…</p>
            </CardContent>
          </Card>
        </section>
      );
    }
    return (
      <section className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {batches.length} batch{batches.length === 1 ? "" : "es"}
          </p>
          <Button onClick={createBatch}>
            <Plus /> New shoot
          </Button>
        </div>

        {batches.length === 0 ? (
          <Card className="mt-6 border-dashed">
            <CardContent className="py-10 text-center">
              <Camera className="mx-auto size-8 text-muted-foreground" />
              <p className="mt-3 font-medium">No shoot batches yet</p>
              <Button className="mt-4" onClick={createBatch}>
                <Plus /> Start your first batch
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="mt-6 grid max-w-5xl gap-4 sm:grid-cols-2 sm:gap-5">
            {[...batches].sort((a, b) => (a.status === "ready" ? 0 : a.status === "done" ? 2 : 1) - (b.status === "ready" ? 0 : b.status === "done" ? 2 : 1)).map((b) => {
              const p = batchProgress(b.id, shootItems);
              const covers = b.photoIds.slice(0, 4);
              return (
                <Card key={b.id} className="flex min-w-0 flex-col overflow-hidden p-0 transition-shadow hover:shadow-md">
                  <button
                    type="button"
                    aria-label={`Open batch ${b.name}`}
                    onClick={() => openBatch(b)}
                    className="min-w-0 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                  <div className="grid grid-cols-4 gap-0.5 bg-muted">
                    {covers.length > 0 ? (
                      covers.map((pid) => {
                        const photo = photoById.get(pid);
                        return photo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img key={pid} src={photo.url} alt="" loading="lazy" className="aspect-square w-full bg-white object-cover" />
                        ) : (
                          <span key={pid} className="aspect-square w-full bg-muted" />
                        );
                      })
                    ) : (
                      <span className="col-span-4 flex aspect-[4/1] items-center justify-center text-neutral-300">
                        <Camera className="size-8" />
                      </span>
                    )}
                  </div>
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="text-base">{b.name}</CardTitle>
                      <Badge variant={b.status === "ready" || b.status === "done" ? "default" : "secondary"}>
                        {p.total > 0 && p.approved === p.total && b.status !== "done" ? "Ready to publish" : BATCH_STATUS_LABEL[b.status]}
                      </Badge>
                    </div>
                    <CardDescription>
                      {new Date(`${b.shootDate}T00:00:00`).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" })} · {b.photoIds.length} photos · {p.total} item{p.total === 1 ? "" : "s"} · {p.approved} approved
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="grid gap-3">
                    <Progress value={p.total ? (p.approved / p.total) * 100 : 0} />
                    <span className="inline-flex items-center gap-1 text-sm font-medium">
                      Open batch <ArrowRight className="size-4" />
                    </span>
                  </CardContent>
                  </button>
                  <div className="mt-auto flex items-center justify-end px-2 pb-2">
                    <Button
                      variant="ghost"
                      className="min-h-11 min-w-11"
                      onClick={() => setDeleteBatchFor(b)}
                      aria-label={`Delete batch ${b.name}`}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        <Dialog open={deleteBatchFor !== null} onOpenChange={(open) => !open && setDeleteBatchFor(null)}>
          <DialogContent className="w-full max-w-[calc(100%-1rem)] min-w-0 sm:max-w-sm">
            <DialogHeader>
              <DialogTitle className="min-w-0 break-words">Delete batch “{deleteBatchFor?.name}”?</DialogTitle>
            </DialogHeader>
            <p className="text-sm break-words text-muted-foreground">
              Its draft items go too. Photos stay in the library. You can undo straight after.
            </p>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDeleteBatchFor(null)}>Cancel</Button>
              <Button variant="destructive" onClick={() => deleteBatchFor && deleteBatch(deleteBatchFor)}>
                Delete batch
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </section>
    );
  }

  // Mitch sees four phases, not seven stages: Upload → Bundle → Review →
  // Publish. Identify/Price/Review are one Review phase (Nice Agent's work,
  // then his exceptions); the internal stages still drive the screens.
  const PHASES = [
    { id: "upload", label: "Upload", stage: "upload" as ShootStageId, count: activeBatch.photoIds.length },
    { id: "bundle", label: "Bundle", stage: "group" as ShootStageId, count: batchItems.length },
    { id: "review", label: "Review", stage: "review" as ShootStageId, count: batchItems.filter((i) => i.approved).length },
    { id: "publish", label: "Publish", stage: "publish" as ShootStageId, count: progress?.published ?? 0 },
  ];
  const phaseIdx = stage === "setup" || stage === "upload" ? 0 : stage === "group" ? 1 : stage === "publish" ? 3 : 2;
  // With Nice Agent (queued / in-progress): Mitch's job is done. No stage
  // stepper, no Identify / Price / Review / Publish detail — just the
  // waiting screen below.
  const withNiceAgent = activeBatch.status === "queued" || activeBatch.status === "in-progress";

  return (
    <section className="mt-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => { setActiveBatchId(null); onRoute(null, "upload"); }}>
          <ArrowLeft /> All batches
        </Button>
        <div className="min-w-0">
          <h2 className="truncate text-xl font-semibold tracking-tight">{activeBatch.name}</h2>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
            <Badge variant={activeBatch.status === "ready" || activeBatch.status === "done" ? "default" : "secondary"}>
              {progress && progress.total > 0 && progress.approved === progress.total && activeBatch.status !== "done" ? "Ready to publish" : BATCH_STATUS_LABEL[activeBatch.status]}
            </Badge>
            <span>
              {new Date(`${activeBatch.shootDate}T00:00:00`).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" })} · {progress?.total ?? 0} items · {progress?.approved ?? 0} approved ·{" "}
              {progress?.published ?? 0} published
            </span>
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
        <Card className="mt-6 gap-3 border-brand/40">
          <CardContent className="flex flex-wrap items-center gap-x-5 gap-y-3 pt-0">
            <div className="grid gap-1.5">
              {handoverChecklist(activeBatch, batchItems)
                .filter((c) => !c.done)
                .map((c) => (
                  <p key={c.id} className="flex items-start gap-2 text-sm font-medium">
                    <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />
                    {c.label}
                  </p>
                ))}
              {canHandOver(activeBatch, batchItems) && (
                <p className="flex items-center gap-2 text-sm font-medium">
                  <Check className="size-4 text-emerald-600" /> Ready to hand over
                </p>
              )}
            </div>
            {stage !== "group" && (
              <Button
                className="ml-auto whitespace-normal"
                disabled={!canHandOver(activeBatch, batchItems)}
                onClick={() => setShowHandover(true)}
              >
                <Handshake /> Hand over to Nice Agent
              </Button>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* ---------- Activity timeline ---------- */}
      {activeBatch.log.length > 0 && (
        <details className="group mt-4 rounded-xl ring-1 ring-foreground/10">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-3.5 text-sm font-medium [&::-webkit-details-marker]:hidden">
            What has happened
            <span className="text-xs font-normal text-muted-foreground tabular-nums">
              {activeBatch.log.length} update{activeBatch.log.length === 1 ? "" : "s"}
            </span>
            <ChevronLeft className="ml-auto size-4 -rotate-90 text-muted-foreground transition-transform group-open:rotate-90" />
          </summary>
          <div className="px-5 pb-5">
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
          </div>
        </details>
      )}

      {withNiceAgent ? (
        <Card className="mt-4">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              {activeBatch.status === "in-progress" ? "Nice Agent is working on it" : "With Nice Agent"}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            <p className="text-sm text-muted-foreground">
              Identifying, cleaning photos, pricing and writing listings.
            </p>
            <p className="text-sm text-muted-foreground">
              {batchItems.length} item{batchItems.length === 1 ? "" : "s"} · {activeBatch.photoIds.length}{" "}
              photo{activeBatch.photoIds.length === 1 ? "" : "s"}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" onClick={takeBack}>
                <Undo2 /> Take it back
              </Button>
              <span className="ml-auto flex flex-wrap gap-1">
                <Button variant="ghost" size="sm" onClick={() => setShowImport(true)}>
                  <Wand2 /> Import AI drafts
                </Button>
                <Button variant="ghost" size="sm" onClick={copySummaryForMuse}>
                  <ClipboardCopy /> Copy batch for Muse
                </Button>
              </span>
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
      <div className="mt-4">
        <Stepper
          steps={PHASES}
          current={phaseIdx}
          done={
            activeBatch.status === "draft"
              ? PHASES.slice(0, phaseIdx).map((_, i) => i)
              : [0, 1, ...(batchItems.length > 0 && batchItems.every((i) => i.approved) ? [2] : [])].filter(
                  (i) => i !== phaseIdx,
                )
          }
          reachable={activeBatch.status === "draft" ? [0, 1] : [0, 1, 2, 3]}
          onStep={(i) => setStageFor(PHASES[i].stage)}
        />
      </div>

      {/* ---------- Stage 1: Upload ---------- */}
      {stage === "setup" || stage === "upload" ? (
        <Card className="mt-4">
          <CardHeader>
            <CardTitle className="text-base">Upload photos</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
              <div className="grid gap-1.5">
                <Label htmlFor="batch-name">Batch name</Label>
                <Input
                  id="batch-name"
                  value={activeBatch.name}
                  onChange={(e) => updateBatch(activeBatch.id, { name: e.target.value })}
                  className="min-w-0"
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="batch-date">Shoot date</Label>
                <Input
                  id="batch-date"
                  type="date"
                  value={activeBatch.shootDate}
                  onChange={(e) => updateBatch(activeBatch.id, { shootDate: e.target.value })}
                  className="min-w-0"
                />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="batch-note">Shoot note</Label>
              <Input
                id="batch-note"
                value={activeBatch.batchNote}
                onChange={(e) => updateBatch(activeBatch.id, { batchNote: e.target.value })}
                className="min-w-0"
              />
            </div>
            <PhotoDropzone
              id="shoot-upload"
              label="Tap to add photos, or drop them here"
              hint="Shoot on white · hero bundle shot first"
              uploading={uploading}
              onFiles={(files) => void handleBatchFiles(files)}
            />
            {uploading && (
              <div className="grid gap-1">
                <Progress value={uploadProgress.total ? (uploadProgress.done / uploadProgress.total) * 100 : 0} />
                <p className="text-sm text-muted-foreground tabular-nums">
                  Uploading {uploadProgress.done} / {uploadProgress.total}…
                </p>
              </div>
            )}
            <p className="text-sm text-muted-foreground">
              {activeBatch.photoIds.length} photo{activeBatch.photoIds.length === 1 ? "" : "s"} in this batch ·{" "}
              {batchItems.length} draft item{batchItems.length === 1 ? "" : "s"} so far
            </p>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-8">
              {activeBatch.photoIds.map((id) => {
                const p = photoById.get(id);
                if (!p) return null;
                return (
                  <span key={id} className="relative flex aspect-square items-center justify-center overflow-hidden rounded-lg border bg-muted">
                    <Camera className="size-6 text-muted-foreground/50" aria-hidden />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.url} alt="Batch photo" loading="lazy" className="absolute inset-0 h-full w-full bg-white object-cover" />
                  </span>
                );
              })}
            </div>
            {activeBatch.photoIds.length === 0 && !uploading && (
              <p className="text-sm text-muted-foreground">No photos yet.</p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button disabled={activeBatch.photoIds.length === 0} onClick={() => setStageFor("group")}>
                Continue to bundling <ArrowRight />
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* ---------- Stage 2: Bundle ---------- */}
      {stage === "group" ? (
        <div className="mt-4 grid gap-4">
          {batchItems.length === 0 && unassignedIds.length === 0 && (
            <Card className="border-dashed">
              <CardContent className="grid justify-items-center gap-3 py-10 text-center">
                <Camera className="size-8 text-muted-foreground" />
                <p className="font-medium">No photos to bundle yet</p>
                <Button onClick={() => setStageFor("upload")}>Add photos first</Button>
              </CardContent>
            </Card>
          )}
          {unassignedIds.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Unassigned photos ({unassignedIds.length})</CardTitle>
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
                      bundle.anchorPhotoId = unassignedIds[0];
                      bundle.groupConfidence = "high";
                      invalidateGroups();
                      setShootItems((prev) => [...prev, bundle]);
                      logToBatch(activeBatch.id, `You bundled ${unassignedIds.length} unassigned photos into one item`, "you");
                      toast.success("Unassigned photos bundled into one item");
                    }}
                  >
                    <Package /> Bundle all unassigned into one item
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
          <div className="grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
            {batchItems.map((item, idx) => (
              <Card
                key={item.id}
                className={cn(item.groupUnsure && "border-amber-500/60")}
              >
                <CardContent className="grid gap-2 px-4 pt-4 pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="text-sm font-semibold">Item {idx + 1}</span>
                    <span className="flex flex-wrap gap-1">
                      {item.groupUnsure ? (
                        <Badge variant="destructive">Needs your call</Badge>
                      ) : (
                        <Badge variant="outline">
                          {item.groupConfidence === "high" ? "Bundling sure" : item.groupConfidence === "low" ? "Bundling unsure" : "Bundling to check"}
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
                        <span key={pid} className={cn("relative w-28 overflow-hidden rounded-md border bg-muted", pid === item.anchorPhotoId && "ring-2 ring-brand")}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={p.url} alt={`Photo ${pi + 1}`} className="aspect-square w-full object-cover" />
                          {pi === 0 && (
                            <Badge className="absolute top-0.5 left-0.5 px-1 py-0 text-[10px]">Hero</Badge>
                          )}
                          <span className="absolute inset-x-0 bottom-0 flex flex-wrap gap-1 bg-black/55 p-1">
                            {pi > 0 && (
                              <button
                                type="button"
                                className="inline-flex min-h-11 items-center rounded-md bg-white/90 px-2 text-xs font-medium text-black"
                                onClick={() => movePhoto(item, pid, "first")}
                                aria-label={`Make photo ${pi + 1} the hero`}
                              >
                                Hero
                              </button>
                            )}
                            <button
                              type="button"
                              className="inline-flex min-h-11 items-center gap-1 rounded-md bg-white/90 px-2 text-xs font-medium text-black"
                              onClick={() => markAnchor(item, pid)}
                              aria-label="Mark as the bundle shot (whole lot together, first)"
                              title="Bundle shot — whole lot together, first"
                            >
                              <Package className="size-3.5" /> Bundle shot
                            </button>
                            {batchItems.length > 1 && (
                              <Select onValueChange={(targetId) => movePhotoTo(item, pid, String(targetId))}>
                                <SelectTrigger
                                  className="min-h-11 w-auto bg-white/90 px-2 text-xs text-black"
                                  aria-label="Move photo to another item"
                                >
                                  <Move className="size-3.5" /> Move to…
                                </SelectTrigger>
                                <SelectContent>
                                  {batchItems
                                    .filter((i) => i.id !== item.id)
                                    .map((other) => (
                                      <SelectItem key={other.id} value={other.id}>
                                        {other.photoIds[0] && photoById.get(other.photoIds[0]) ? (
                                          // eslint-disable-next-line @next/next/no-img-element
                                          <img src={photoById.get(other.photoIds[0])!.url} alt="" className="size-8 rounded object-cover" />
                                        ) : null}
                                        Item {batchItems.indexOf(other) + 1}
                                        {other.title ? ` — ${other.title}` : ""}
                                      </SelectItem>
                                    ))}
                                </SelectContent>
                              </Select>
                            )}
                          </span>
                        </span>
                      );
                    })}
                  </div>
                  {item.groupNote && <p className="text-xs text-muted-foreground">{item.groupNote}</p>}
                  <div className="flex flex-wrap gap-1.5">
                    <details className="group relative min-w-0">
                      <summary className="flex min-h-11 cursor-pointer list-none items-center rounded-md px-3 text-sm font-medium ring-1 ring-foreground/15 [&::-webkit-details-marker]:hidden">
                        More — split, merge, move
                      </summary>
                      <div className="mt-2 flex flex-wrap gap-1.5">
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
                        {item.photoIds.slice(1).map((pid, i) => (
                          <SelectItem key={pid} value={String(i + 1)}>
                            {photoById.get(pid) ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={photoById.get(pid)!.url} alt="" className="size-8 rounded object-cover" />
                            ) : null}
                            Split after photo {i + 1}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select onValueChange={(targetId) => mergeItem(item, String(targetId))} disabled={batchItems.length < 2}>
                      <SelectTrigger className="w-[150px]" aria-label="Merge with another item">
                        <Merge className="size-4" />
                        <SelectValue placeholder="Merge with…" />
                      </SelectTrigger>
                      <SelectContent>
                        {batchItems
                          .filter((i) => i.id !== item.id)
                          .map((other) => (
                            <SelectItem key={other.id} value={other.id}>
                              {other.photoIds[0] && photoById.get(other.photoIds[0]) ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={photoById.get(other.photoIds[0])!.url} alt="" className="size-8 rounded object-cover" />
                              ) : null}
                              Item {batchItems.indexOf(other) + 1}
                              {other.title ? ` — ${other.title}` : ""}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                    <Button
                      size="sm"
                      variant={item.groupUnsure ? "destructive" : "outline"}
                      onClick={() => toggleUnsure(item)}
                      title="Flag this bundle as unsure — it stays in “Needs your call” until you decide"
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
                            {photoById.get(id) ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={photoById.get(id)!.url} alt="" className="size-8 rounded object-cover" />
                            ) : null}
                            Unassigned photo {i + 1}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button size="sm" variant="ghost" className="min-h-11" onClick={() => deleteShootItem(item)} aria-label="Remove draft item">
                      <Trash2 /> Remove item
                    </Button>
                      </div>
                    </details>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => setStageFor("upload")}>
              <ChevronLeft /> Back to upload
            </Button>
            {activeBatch.status !== "draft" ? (
              <Button onClick={() => setStageFor("review")}>
                Back to review <ArrowRight />
              </Button>
            ) : !activeBatch.groupsConfirmed ? (
              <Button disabled={batchItems.length === 0} onClick={confirmGroups}>
                <Check /> Confirm bundles look right
              </Button>
            ) : (
              <Button disabled={!canHandOver(activeBatch, batchItems)} onClick={() => setShowHandover(true)}>
                <Handshake /> Hand over to Nice Agent
              </Button>
            )}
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
          stockItems={items}
          onBatchUpdate={(patch) => updateBatch(activeBatch.id, patch)}
          onLog={(text, actor) => logToBatch(activeBatch.id, text, actor)}
          onSplit={splitItem}
          onMerge={mergeItem}
          onMovePhoto={movePhotoTo}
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
          saveItem={saveItem}
          onLog={(text, actor) => logToBatch(activeBatch.id, text, actor)}
          onBatchUpdate={(patch) => updateBatch(activeBatch.id, patch)}
        />
      )}
        </>
      )}

      <Dialog open={showHandover} onOpenChange={setShowHandover}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hand over to Nice Agent?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {batchItems.length} item{batchItems.length === 1 ? "" : "s"} in this batch. Nothing is published
            by handing over.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowHandover(false)}>
              Not yet
            </Button>
            <Button onClick={handOver} autoFocus>
              <Handshake /> Hand over
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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

      <Dialog open={showShortcuts} onOpenChange={setShowShortcuts}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Keyboard shortcuts</DialogTitle>
          </DialogHeader>
          <div className="grid gap-2 text-sm">
            <p><kbd className="rounded border px-1.5 py-0.5 font-mono text-xs">J</kbd> / <kbd className="rounded border px-1.5 py-0.5 font-mono text-xs">K</kbd> — next / previous item</p>
            <p><kbd className="rounded border px-1.5 py-0.5 font-mono text-xs">A</kbd> — approve &amp; next</p>
            <p><kbd className="rounded border px-1.5 py-0.5 font-mono text-xs">S</kbd> — skip item</p>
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
