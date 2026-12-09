"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  Check,
  ClipboardCopy,
  Download,
  ExternalLink,
  Package,
  TriangleAlert,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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

const PLATFORMS: ShootPlatform[] = ["eBay", "Marketplace", "Depop", "Vinted"];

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

export function ShootPublish(props: ShootPublishProps) {
  const { batch, items, photoById, stockItems, onUpdate, onStage, onSendEbayDraft, onPublishEbay, onLog, onBatchUpdate } = props;
  const [busyId, setBusyId] = useState<string | null>(null);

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

  function markListed(item: ShootItem, platform: ShootPlatform) {
    onUpdate(item.id, {
      platforms: { ...item.platforms, [platform]: { status: "listed", url: "", error: "", updatedAt: new Date().toISOString() } },
      workStatus: "done",
    });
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
    toast.success("Export pack downloaded — photos in order, copy ready to paste");
  }

  const allPosted = approved.length > 0 && approved.every((i) => i.workStatus === "done");

  return (
    <div className="mt-4 grid gap-4">
      <Alert>
        <TriangleAlert className="size-4" />
        <AlertTitle>No silent auto-publish anywhere</AlertTitle>
        <AlertDescription>
          eBay goes out as a draft first and only goes live when you tap Publish. Marketplace, Depop and
          Vinted have no listing API for individual sellers — the export pack is the honest route: cleaned
          photos in order plus copy-paste text, and you press Publish on each site yourself.
        </AlertDescription>
      </Alert>

      {blocked.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Not ready to publish ({blocked.length})</CardTitle>
            <CardDescription>These items are not in the matrix yet — fix the reason, then approve them in Review.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2">
            {blocked.map((it) => (
              <p key={it.id} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">{it.title || "Untitled item"}</span>
                {needsGroupingCall(it) ? (
                  <Badge variant="destructive">Needs your call — grouping unclear</Badge>
                ) : (
                  <Badge variant="outline">{ITEM_WORK_LABEL[it.workStatus]}</Badge>
                )}
                {it.isBundle && (
                  <Badge className="gap-1">
                    <Package className="size-3" /> Bundle lot
                  </Badge>
                )}
              </p>
            ))}
          </CardContent>
        </Card>
      )}

      {approved.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Nothing approved yet. Work the Review queue first — approving creates each item in Stock, then it
            appears here.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Platform matrix — {approved.length} approved item{approved.length === 1 ? "" : "s"}</CardTitle>
            <CardDescription>
              Rows are items, columns are platforms. One SKU links every copy, so a sale on one platform
              means marking the others sold — never list the same unique item twice.
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Item</TableHead>
                  <TableHead>Price</TableHead>
                  {PLATFORMS.map((p) => (
                    <TableHead key={p}>{p}</TableHead>
                  ))}
                  <TableHead>Export pack</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {approved.map((it) => {
                  const stock = linked(it);
                  const ebay = ebayStatus(it);
                  return (
                    <TableRow key={it.id}>
                      <TableCell className="max-w-48">
                        <span className="block font-medium">{it.title}</span>
                        <span className="flex flex-wrap gap-1">
                          {it.isBundle && (
                            <Badge className="gap-1">
                              <Package className="size-3" /> Bundle lot
                            </Badge>
                          )}
                          <span className="text-xs text-muted-foreground">{ITEM_WORK_LABEL[it.workStatus]}</span>
                        </span>
                      </TableCell>
                      <TableCell className="tabular-nums">{aud(it.price)}</TableCell>
                      <TableCell>
                        <div className="grid gap-1.5">
                          {cellBadge(ebay)}
                          {stock?.platforms.eBay.url && (
                            <a href={stock.platforms.eBay.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
                              View live <ExternalLink className="size-3" />
                            </a>
                          )}
                          {ebay === "not-started" || ebay === "ready" ? (
                            <Button size="sm" variant="outline" disabled={busyId === it.id || !stock} onClick={() => void sendDraft(it)}>
                              Send draft
                            </Button>
                          ) : ebay === "draft-sent" ? (
                            <Button size="sm" disabled={busyId === it.id} onClick={() => publish(it)}>
                              Publish
                            </Button>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="grid gap-1.5">
                          {cellBadge(it.platforms.Marketplace.status)}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              void copyText(it.copy.Marketplace || "").then((ok) => ok && toast.success("Marketplace copy copied"));
                            }}
                          >
                            <ClipboardCopy /> Copy
                          </Button>
                          {it.platforms.Marketplace.status !== "listed" && (
                            <Button size="sm" variant="ghost" onClick={() => markListed(it, "Marketplace")}>
                              <Check /> Mark listed
                            </Button>
                          )}
                        </div>
                      </TableCell>
                      {(["Depop", "Vinted"] as const).map((p) => (
                        <TableCell key={p}>
                          <div className="grid gap-1.5">
                            {cellBadge(it.platforms[p].status)}
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                void copyText(it.copy[p] || "").then((ok) => ok && toast.success(`${p} copy copied`));
                              }}
                            >
                              <ClipboardCopy /> Copy
                            </Button>
                            {it.platforms[p].status !== "listed" && (
                              <Button size="sm" variant="ghost" onClick={() => markListed(it, p)}>
                                <Check /> Mark listed
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      ))}
                      <TableCell>
                        <Button size="sm" variant="outline" onClick={() => downloadPack(it)}>
                          <Download /> Pack (.md)
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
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
          <span className="self-center text-xs text-muted-foreground">
            “Mark batch done” lights up once every approved item is marked done.
          </span>
        )}
      </div>
    </div>
  );
}
