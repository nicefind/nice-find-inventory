import { NextRequest, NextResponse } from "next/server";
import { listingUrl, publishOffer } from "../../../../lib/ebay";
import { getSupabase } from "../../../../lib/supabase";
import type { Item, PlatformInfo } from "../../../../lib/types";

// POST /api/ebay/publish { itemId } — publish a draft offer on eBay.
// This is the ONLY step that makes a listing live, and it only runs when
// Mitch taps "Publish on eBay" in the app.
export async function POST(req: NextRequest) {
  const supabase = getSupabase();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase isn't set up yet." },
      { status: 500 },
    );
  }
  let itemId = "";
  try {
    itemId = String((await req.json()).itemId || "");
  } catch {
    return NextResponse.json({ error: "No item was sent." }, { status: 400 });
  }
  if (!itemId) return NextResponse.json({ error: "No item was sent." }, { status: 400 });

  const { data: row, error: loadErr } = await supabase
    .from("items")
    .select("*")
    .eq("id", itemId)
    .single();
  if (loadErr || !row) {
    return NextResponse.json({ error: "Could not find that item." }, { status: 404 });
  }
  const item = row as unknown as Item;
  const offerId = (row as Record<string, unknown>).ebay_offer_id as string | undefined;
  if (!offerId) {
    return NextResponse.json(
      { error: "There is no eBay draft for this item yet — send a draft first." },
      { status: 400 },
    );
  }

  try {
    const { listingId } = await publishOffer(offerId);
    const url = listingUrl(listingId);
    const today = new Date().toISOString().slice(0, 10);
    const platforms = (item.platforms || {}) as Record<string, PlatformInfo>;
    const nextPlatforms = {
      ...platforms,
      eBay: { status: "Listed", listedDate: today, url },
    };
    const { error: saveErr } = await supabase
      .from("items")
      .update({
        ebay_draft_status: "published",
        platforms: nextPlatforms,
      })
      .eq("id", item.id);
    if (saveErr) {
      // The listing IS live on eBay — the app just could not record it.
      // Tell Mitch the link so nothing is lost.
      return NextResponse.json({
        ok: true,
        listingId,
        listingUrl: url,
        warning:
          "The listing is live on eBay, but the app could not save the link — re-run supabase/schema.sql, then paste the link into the item's eBay URL yourself.",
      });
    }
    return NextResponse.json({ ok: true, listingId, listingUrl: url });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "eBay would not publish the draft." },
      { status: 502 },
    );
  }
}
