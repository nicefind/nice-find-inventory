"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CopyButton } from "@/components/copy-button";
import { PlatformChips } from "@/components/platform-chips";
import { aud, todayLocal, type Item, type LibraryPhoto, type PlatformName } from "@/lib/types";
import { platformDescription, sanitizeStoredCopy } from "@/lib/platformCopy";
import {
  downloadText,
  exportPackText,
  slugify,
  type ShootBatch,
  type ShootItem,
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
  /** The same save path as the item screen — mark-listed persists (#1). */
  saveItem: (item: Item) => Promise<boolean>;
  onLog: (text: string, actor: "you" | "nice-agent" | "system") => void;
  onBatchUpdate: (patch: Partial<ShootBatch>) => void;
}

const PLATFORMS: PlatformName[] = ["eBay", "Marketplace", "Depop"];
const PHOTO_LIMITS: Record<PlatformName, number> = { eBay: 24, Marketplace: 10, Depop: 4 };

/** A listing link is mandatory to mark listed on eBay/Depop (Mitch,
 *  12 Dec 2026) — it is what puts the item in the public shop.
 *  Marketplace is exempt (never in the shop). */
function isListingUrl(value: string): boolean {
  const v = value.trim();
  return v.length > 3 && !/\s/.test(v) && v.includes(".");
}

export function ShootPublish(props: ShootPublishProps) {
  const { batch, items, photoById, stockItems, onUpdate, onStage, saveItem, onLog, onBatchUpdate } = props;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [platform, setPlatform] = useState<PlatformName>("eBay");
  const [urlDraft, setUrlDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const approved = items.filter((i) => i.approved);
  const blocked = items.filter((i) => !i.approved);
  const photoUrls = (item: ShootItem) =>
    item.photoIds.map((pid) => item.cleanedUrls[pid] ?? photoById.get(pid)?.url ?? "").filter(Boolean);

  function linked(item: ShootItem): Item | null {
    return stockItems.find((s) => s.id === item.linkedItemId) || null;
  }

  /** Listed truth comes from the Stock row when linked (it is what the
   *  shop reads); the shoot cell mirrors it. */
  function isListed(item: ShootItem, pl: PlatformName): boolean {
    const stock = linked(item);
    if (stock) return stock.platforms[pl]?.status === "Listed";
    return item.platforms[pl].status === "listed" || item.platforms[pl].status === "published";
  }
  const itemDone = (item: ShootItem) => PLATFORMS.some((pl) => isListed(item, pl));

  const selected = approved.find((i) => i.id === selectedId) || approved.find((i) => !itemDone(i)) || approved[0] || null;
  const selectedIdx = selected ? approved.indexOf(selected) : -1;
  const doneCount = approved.filter(itemDone).length;
  const allPosted = approved.length > 0 && doneCount === approved.length;

  // URL reseeds per item + platform — never carries across tabs (#1).
  useEffect(() => {
    if (!selected) return;
    const stock = linked(selected);
    setUrlDraft(stock?.platforms[platform]?.url ?? selected.platforms[platform].url ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id, platform]);

  /** Copy truth: reviewed copy stored on the Stock item wins, then the
   *  shoot copy, then generated from the Stock item — Publish and the
   *  sell panel can no longer diverge (#6). */
  function copyFor(item: ShootItem, pl: PlatformName): string {
    const stock = linked(item);
    return sanitizeStoredCopy(stock?.copy?.[pl] || item.copy[pl] || "", stock?.priceNotes) || (stock ? platformDescription(pl, stock) : item.masterDescription || "");
  }

  async function markListed(item: ShootItem, pl: PlatformName, url: string) {
    if (busyRef.current) return;
    if (pl !== "Marketplace" && !isListingUrl(url)) return;
    const stock = linked(item);
    if (!stock) {
      toast.error("Not in Stock yet — approve it in Review first");
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      const ok = await saveItem({
        ...stock,
        platforms: {
          ...stock.platforms,
          [pl]: {
            ...stock.platforms[pl],
            status: "Listed",
            listedDate: stock.platforms[pl]?.listedDate || todayLocal(),
            url: url.trim(),
            needsTakedown: undefined,
            staleSince: undefined,
          },
        },
      });
      if (!ok) return; // saveItem already toasted; nothing marked locally
      onUpdate(item.id, {
        platforms: {
          ...item.platforms,
          [pl]: { status: "listed", url: url.trim(), error: "", updatedAt: new Date().toISOString() },
        },
        workStatus: "done",
      });
      onLog(`Marked “${item.title}” as listed on ${pl}`, "you");
      toast.success(`Marked as listed on ${pl}`);
      // Auto-advance to the next item that still needs posting (#18).
      const next = approved.find((i) => i.id !== item.id && !itemDone(i));
      if (next) {
        setSelectedId(next.id);
        const firstOpen = PLATFORMS.find((p) => !isListed(next, p));
        if (firstOpen) setPlatform(firstOpen);
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function downloadPack(item: ShootItem) {
    downloadText(`${slugify(item.title || "item")}-listing-pack.md`, exportPackText(item, photoUrls(item)));
    onLog(`Export pack downloaded for “${item.title}”`, "you");
    toast.success("Export pack downloaded");
  }

  const selectedListed = selected ? isListed(selected, platform) : false;
  const urlNeeded = platform !== "Marketplace" && !selectedListed && !isListingUrl(urlDraft);
  const photos = selected ? photoUrls(selected) : [];
  const firstN = photos.slice(0, PHOTO_LIMITS[platform]);

  return (
    <div className="mt-4 grid min-w-0 gap-4">
      {blocked.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {blocked.length} item{blocked.length === 1 ? "" : "s"} not approved yet —{" "}
          <button type="button" className="inline-flex min-h-11 items-center font-medium text-brand hover:underline" onClick={() => onStage("review")}>
            back to Review
          </button>
        </p>
      )}
      {approved.length === 0 ? (
        <Card>
          <CardContent className="grid justify-items-center gap-3 py-10 text-center">
            <p className="text-sm text-muted-foreground">Nothing approved yet.</p>
            <Button variant="outline" onClick={() => onStage("review")}>
              <ArrowLeft /> Back to Review
            </Button>
          </CardContent>
        </Card>
      ) : selected && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-medium tabular-nums">
              Item {selectedIdx + 1} of {approved.length} · {doneCount} of {approved.length} listed
            </p>
            <span className="ml-auto flex flex-wrap gap-1.5">
              {approved.map((it, i) => (
                <button
                  key={it.id}
                  type="button"
                  aria-label={`Publish item ${i + 1}: ${it.title}${itemDone(it) ? ", listed" : ""}`}
                  aria-current={it.id === selected.id || undefined}
                  onClick={() => setSelectedId(it.id)}
                  className={cn(
                    "flex size-11 items-center justify-center rounded-full border text-xs font-semibold",
                    it.id === selected.id
                      ? "border-foreground bg-foreground text-background"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {itemDone(it) ? <Check className="size-4" /> : i + 1}
                </button>
              ))}
            </span>
          </div>

          <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
            <div className="grid min-w-0 content-start gap-3">
              <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-2xl bg-muted ring-1 ring-foreground/10">
                {photos[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photos[0]} alt={selected.title} className="h-full w-full bg-white object-contain p-2" />
                ) : (
                  <span className="text-sm text-muted-foreground">No photo</span>
                )}
              </div>
              <p className="text-xs text-muted-foreground tabular-nums">
                {photos.length} photo{photos.length === 1 ? "" : "s"} · {platform} takes {PHOTO_LIMITS[platform]}
                {platform === "Depop" ? " from the phone app, hero first" : ""}
              </p>
              {firstN.length > 0 && (
                <>
                  <div className="flex flex-wrap gap-1.5" aria-label={`First ${firstN.length} photos for ${platform}`}>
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

            <section className="grid min-w-0 content-start gap-4 rounded-2xl p-5 ring-1 ring-foreground/10">
              <div className="min-w-0">
                <h3 className="font-semibold break-words">{selected.title}</h3>
                <p className="text-sm text-muted-foreground tabular-nums">{aud(selected.price)} asking</p>
              </div>
              <PlatformChips
                value={platform}
                onChange={setPlatform}
                status={Object.fromEntries(
                  PLATFORMS.map((pl) => [pl, isListed(selected, pl) ? "Listed" : "Not listed"]),
                )}
              />
              <div className="grid gap-2">
                <CopyButton label="Copy title" text={selected.title} className="justify-start whitespace-normal" />
                <CopyButton
                  label={`Copy price — ${aud(selected.price)}`}
                  text={String(selected.price)}
                  className="justify-start whitespace-normal"
                />
                <CopyButton
                  label={`Copy ${platform} description`}
                  text={copyFor(selected, platform)}
                  className="justify-start whitespace-normal"
                />
                {!copyFor(selected, platform) && (
                  <p className="text-xs break-words text-muted-foreground">
                    No {platform} copy yet — it generates on approve in Review.
                  </p>
                )}
              </div>
              <form
                className="grid gap-1.5 border-t pt-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  void markListed(selected, platform, urlDraft);
                }}
              >
                <Label htmlFor="publish-listing-url">
                  Listing URL{platform === "Marketplace" ? " (optional)" : ""}
                </Label>
                <Input
                  id="publish-listing-url"
                  value={urlDraft}
                  onChange={(e) => setUrlDraft(e.target.value)}
                  placeholder="Paste the listing link"
                  className="min-w-0"
                />
                <div className="mt-1 flex flex-wrap gap-2">
                  <Button type="submit" className="whitespace-normal" disabled={busy || selectedListed || urlNeeded}>
                    <Check />{" "}
                    {busy
                      ? "Saving…"
                      : selectedListed
                        ? `Listed on ${platform}`
                        : `Mark listed on ${platform}`}
                  </Button>
                  <Button type="button" variant="ghost" className="whitespace-normal" onClick={() => downloadPack(selected)}>
                    Pack (.md)
                  </Button>
                </div>
                {urlNeeded && (
                  <p className="text-xs break-words text-muted-foreground">
                    Paste the listing link to mark it listed — it’s what puts the item in the public shop.
                  </p>
                )}
                {!linked(selected) && (
                  <p className="text-xs break-words text-amber-700 dark:text-amber-300">
                    Not in Stock yet — approve it in Review to create the Stock item.
                  </p>
                )}
                {selectedListed && (
                  <Badge variant="secondary" className="w-fit">
                    Live on {platform}
                  </Badge>
                )}
              </form>
            </section>
          </div>
        </>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" className="whitespace-normal" onClick={() => onStage("review")}>
          <ArrowLeft /> Back to review
        </Button>
        <Button
          className="whitespace-normal"
          disabled={!allPosted || batch.status === "done"}
          onClick={() => {
            onBatchUpdate({ status: "done" });
            onLog("Batch marked done — every approved item is listed", "you");
            toast.success("Batch done — nice work");
          }}
        >
          <Check /> {batch.status === "done" ? "Batch done" : "Mark batch done"}
        </Button>
        {!allPosted && approved.length > 0 && (
          <p className="text-xs break-words text-muted-foreground">
            Mark each item listed on at least one platform to finish the batch.
          </p>
        )}
      </div>
    </div>
  );
}
