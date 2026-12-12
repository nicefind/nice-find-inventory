"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  Check,
  ClipboardCopy,
  Download,
  ExternalLink,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { aud, type Item, type LibraryPhoto } from "@/lib/types";
import {
  ITEM_WORK_LABEL,
  copyText,
  downloadText,
  exportPackText,
  needsGroupingCall,
  slugify,
  type ShootBatch,
  type ShootItem,
  type ShootPlatform,
  type ShootStageId,
} from "@/lib/shoot";

interface ShootPublishProps {
  batch: ShootBatch;
  items: ShootItem[];
  library: LibraryPhoto[];
  photoById: Map<string, LibraryPhoto>;
  stockItems: Item[];
  onUpdate: (id: string, patch: Partial<ShootItem>) => void;
  onStage: (s: ShootStageId) => void;
  onSendEbayDraft: (item: Item) => Promise<void>;
  onPublishEbay: (item: Item) => void;
  patchItem: (id: string, patch: Partial<Item>) => void;
  onLog: (text: string, actor: "you" | "nice-agent" | "system") => void;
  onBatchUpdate: (patch: Partial<ShootBatch>) => void;
}

const PLATFORMS: ShootPlatform[] = ["eBay", "Marketplace", "Depop"];
const PHOTO_LIMITS: Record<string, number> = { eBay: 24, Marketplace: 10, Depop: 4 };

function cellBadge(status: string) {
  switch (status) {
    case "published":
    case "listed":
      return <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">Live</Badge>;
    case "draft-sent":
      return <Badge variant="secondary">Draft sent</Badge>;
    case "exported":
      return <Badge variant="secondary">Exported</Badge>;
    case "ready":
      return <Badge variant="outline">Ready</Badge>;
    case "failed":
      return <Badge variant="destructive">Failed</Badge>;
    default:
      return <Badge variant="outline">Not started</Badge>;
  }
}

/** A listing link is mandatory to mark listed (Mitch, 12 Dec 2026) —
 *  it is what puts the item in the public shop. Accept pasted links
 *  with or without the scheme. */
function isListingUrl(value: string): boolean {
  const v = value.trim();
  return v.length > 3 && !/\s/.test(v) && v.includes(".");
}

export function ShootPublish(props: ShootPublishProps) {
  const { batch, items, photoById, stockItems, onUpdate, onStage, onSendEbayDraft, onPublishEbay, onLog, onBatchUpdate } = props;
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [platform, setPlatform] = useState<ShootPlatform>("eBay");
  const [urlDraft, setUrlDraft] = useState("");

  const approved = items.filter((i) => i.approved);
  const blocked = items.filter((i) => !i.approved);
  const photoUrls = (item: ShootItem) => item.photoIds.map((pid) => item.cleanedUrls[pid] ?? photoById.get(pid)?.url ?? "").filter(Boolean);

  function linked(item: ShootItem): Item | null {
    return stockItems.find((s) => s.id === item.linkedItemId) || null;
  }

  /** eBay status is read from the linked Stock item (the source of truth
   *  after the draft/publish calls) — the shoot cell mirrors it. */
  function ebayStatus(item: ShootItem): string {
    const stock = linked(item);
    if (!stock) return "not-started";
    if (stock.ebayDraftStatus === "published") return "published";
    if (stock.ebayDraftStatus === "draft") return "draft-sent";
    return item.platforms.eBay.status;
  }

  async function sendDraft(item: ShootItem) {
    const stock = linked(item);
    if (!stock) {
      toast.error("Approve this item first — it needs a Stock item to draft from");
      return;
    }
    setBusyId(item.id);
    await onSendEbayDraft(stock);
    onUpdate(item.id, { platforms: { ...item.platforms, eBay: { status: "draft-sent", url: "", error: "", updatedAt: new Date().toISOString() } } });
    onLog(`eBay draft sent for “${item.title}” — not live yet`, "you");
    setBusyId(null);
  }

  function publish(item: ShootItem) {
    const stock = linked(item);
    if (!stock) return;
    onPublishEbay(stock);
    onUpdate(item.id, { platforms: { ...item.platforms, eBay: { status: "published", url: stock.platforms.eBay.url, error: "", updatedAt: new Date().toISOString() } } });
    onLog(`Published “${item.title}” on eBay`, "you");
  }

  function markListed(item: ShootItem, platform: ShootPlatform, url = "") {
    if (!isListingUrl(url)) return;
    onUpdate(item.id, {
      platforms: { ...item.platforms, [platform]: { status: "listed", url, error: "", updatedAt: new Date().toISOString() } },
      workStatus: "done",
    });
    const stock = linked(item);
    if (stock && platform !== "Vinted") {
      props.patchItem(stock.id, {
        status: "Listed",
        platforms: {
          ...stock.platforms,
          [platform]: { status: "Listed", listedDate: new Date().toISOString().slice(0, 10), url },
        },
      });
    }
    onLog(`Marked “${item.title}” as listed on ${platform}`, "you");
    toast.success(`Marked as listed on ${platform}`);
  }

  function downloadPack(item: ShootItem) {
    downloadText(`${slugify(item.title || "item")}-listing-pack.md`, exportPackText(item, photoUrls(item)));
    onUpdate(item.id, {
      platforms: {
        ...item.platforms,
        Depop: { ...item.platforms.Depop, status: "exported", updatedAt: new Date().toISOString() },
        Vinted: { ...item.platforms.Vinted, status: "exported", updatedAt: new Date().toISOString() },
      },
    });
    onLog(`Export pack downloaded for “${item.title}” (Depop + Vinted)`, "you");
    toast.success("Export pack downloaded");
  }

  const allPosted = approved.length > 0 && approved.every((i) => i.workStatus === "done");
  const selected = approved.find((i) => i.id === selectedId) || approved[0] || null;
  const selectedIdx = selected ? approved.indexOf(selected) : -1;
  const postingsDone = approved.reduce(
    (n, i) => n + PLATFORMS.filter((pl) => i.platforms[pl].status === "listed" || i.platforms[pl].status === "published").length,
    0,
  );
  const copyFor = (item: ShootItem, pl: ShootPlatform) => item.copy[pl] || item.masterDescription || "";
  const doCopy = (label: string, text: string) =>
    void copyText(text).then((ok) => ok && toast.success(`${label} copied`));

  return (
    <div className="mt-4 grid min-w-0 gap-4">
      {blocked.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {blocked.length} item{blocked.length === 1 ? "" : "s"} not approved yet —{" "}
          <button type="button" className="font-medium text-brand hover:underline" onClick={() => onStage("review")}>
            back to Review
          </button>
        </p>
      )}
      {approved.length === 0 ? (
        <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">Nothing approved yet.</CardContent></Card>
      ) : selected && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-medium">
              Item {selectedIdx + 1} of {approved.length} · {postingsDone} of {approved.length * PLATFORMS.length} postings done
            </p>
            <span className="ml-auto flex gap-1.5">
              {approved.map((it, i) => (
                <button
                  key={it.id}
                  type="button"
                  aria-label={`Publish item ${i + 1}: ${it.title}`}
                  onClick={() => { setSelectedId(it.id); setUrlDraft(""); }}
                  className={cn("flex size-9 items-center justify-center rounded-full border text-xs font-semibold",
                    it.id === selected.id ? "border-foreground bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}
                >
                  {it.workStatus === "done" ? <Check className="size-4" /> : i + 1}
                </button>
              ))}
            </span>
          </div>

          <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
            <div className="grid min-w-0 content-start gap-3">
              <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-2xl bg-white ring-1 ring-foreground/10">
                {photoUrls(selected)[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photoUrls(selected)[0]} alt={selected.title} className="h-full w-full object-contain p-2" />
                ) : <span className="text-sm text-neutral-400">No photo</span>}
              </div>
              <p className="text-xs text-muted-foreground">
                {photoUrls(selected).length} photos · {platform} takes {PHOTO_LIMITS[platform]}
                {platform === "Depop" ? " from the phone app, hero first" : ""}
              </p>
            </div>

            <section className="grid min-w-0 content-start gap-4 rounded-2xl p-5 ring-1 ring-foreground/10">
              <div className="min-w-0">
                <h3 className="font-semibold break-words">{selected.title}</h3>
                <p className="text-sm text-muted-foreground">{aud(selected.price)} asking</p>
              </div>
              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Platform">
                {PLATFORMS.map((pl) => (
                  <button
                    key={pl}
                    type="button"
                    role="tab"
                    aria-selected={platform === pl}
                    onClick={() => setPlatform(pl)}
                    className={cn("inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium",
                      platform === pl ? "border-foreground bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}
                  >
                    <span className={cn("size-2 rounded-full",
                      selected.platforms[pl].status === "listed" || selected.platforms[pl].status === "published" ? "bg-emerald-500" : "bg-neutral-300")} />
                    {pl}
                  </button>
                ))}
              </div>
              <div className="grid gap-2">
                <Button variant="outline" className="justify-start" onClick={() => doCopy("Title", selected.title)}>
                  <ClipboardCopy /> Copy title
                </Button>
                <Button variant="outline" className="justify-start" onClick={() => doCopy("Price", String(selected.price))}>
                  <ClipboardCopy /> Copy price — {aud(selected.price)}
                </Button>
                <Button variant="outline" className="justify-start" disabled={!copyFor(selected, platform)}
                  onClick={() => doCopy(`${platform} description`, copyFor(selected, platform))}>
                  <ClipboardCopy /> Copy {platform} description
                </Button>
                {!copyFor(selected, platform) && (
                  <p className="text-xs text-muted-foreground">No {platform} copy yet — generate it in Review, card 4.</p>
                )}
              </div>
              <div className="grid gap-1.5 border-t pt-4">
                <Label htmlFor="listing-url">Listing URL</Label>
                <Input id="listing-url" value={urlDraft} onChange={(e) => setUrlDraft(e.target.value)}
                  placeholder="Paste the listing link — required to mark listed" />
                <div className="mt-1 flex flex-wrap gap-2">
                  <Button disabled={selected.platforms[platform].status === "listed" || !isListingUrl(urlDraft)}
                    onClick={() => markListed(selected, platform, urlDraft.trim())}>
                    <Check /> {selected.platforms[platform].status === "listed" ? `Listed on ${platform}` : `Mark listed on ${platform}`}
                  </Button>
                  <Button variant="ghost" onClick={() => downloadPack(selected)}>
                    <Download /> Pack (.md)
                  </Button>
                </div>
                {!isListingUrl(urlDraft) && selected.platforms[platform].status !== "listed" && (
                  <p className="text-xs text-muted-foreground">Paste the listing link to mark it listed — it’s what puts the item in the public shop.</p>
                )}
                {!linked(selected) && (
                  <p className="text-xs text-amber-700 dark:text-amber-300">Not in Stock yet — approve it in Review to create the Stock item.</p>
                )}
              </div>
            </section>
          </div>
        </>
      )}

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => onStage("review")}>
          <ArrowLeft /> Back to review
        </Button>
        <Button
          disabled={!allPosted}
          onClick={() => {
            onBatchUpdate({ status: "done" });
            onLog("Batch marked done — every approved item is live or exported", "you");
            toast.success("Batch done — nice work");
          }}
        >
          <Check /> Mark batch done
        </Button>
        {!allPosted && approved.length > 0 && (
          <p className="self-center text-xs text-muted-foreground">Mark each item listed on at least one platform to finish the batch.</p>
        )}
      </div>
    </div>
  );
}
