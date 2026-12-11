import { NextRequest, NextResponse } from "next/server";
import { createDraftOffer, ebayEnvironment } from "../../../../lib/ebay";
import { getSupabase } from "../../../../lib/supabase";
import { ebayDescription } from "../../../../lib/platformCopy";
import type { Item } from "../../../../lib/types";

// POST /api/ebay/draft { itemId } — create an eBay draft for an item.
// The offer stays UNPUBLISHED: nothing is visible to buyers until Mitch
// taps "Publish on eBay". Returns the offer ID.
export async function POST(req: NextRequest) {
  const supabase = getSupabase();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase isn't set up yet — the app needs it to send drafts to eBay." },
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
  // Supabase rows are snake_case; the app's Item type is camelCase.
  // Map the fields this route (and ebayDescription) read, or they come
  // back undefined — askingPrice was the one that bit first.
  const r = row as Record<string, unknown>;
  const item = {
    ...(row as unknown as Item),
    askingPrice: Number(r.asking_price ?? 0),
    eraBrand: String(r.era_brand ?? ""),
    pickupLocation: String(r.pickup_location ?? ""),
    priceNotes: String(r.price_notes ?? ""),
  };
  const askingPrice = item.askingPrice;
  if (askingPrice <= 0) {
    return NextResponse.json(
      { error: "Set an asking price first — eBay needs a price." },
      { status: 400 },
    );
  }
  const photoUrls = (Array.isArray(item.photos) ? item.photos : []).filter((u) =>
    u.startsWith("http"),
  );
  if (photoUrls.length === 0) {
    return NextResponse.json(
      { error: "Add a photo to this item first — eBay needs a photo link." },
      { status: 400 },
    );
  }

  try {
    const { offerId } = await createDraftOffer({
      sku: item.id,
      title: item.title,
      description: item.description || item.title,
      listingDescription: ebayDescription(item),
      condition: item.condition || "",
      photoUrls,
      price: askingPrice,
    });

    const { error: saveErr } = await supabase
      .from("items")
      .update({ ebay_offer_id: offerId, ebay_draft_status: "draft" })
      .eq("id", item.id);
    if (saveErr) {
      // The draft exists on eBay, but the app could not remember it — almost
      // always because supabase/schema.sql has not been re-run yet (the new
      // ebay_offer_id / ebay_draft_status columns are missing).
      return NextResponse.json(
        {
          error:
            "The draft was created on eBay, but the app could not save the offer ID — re-run supabase/schema.sql in the Supabase SQL Editor, then send the draft again.",
        },
        { status: 500 },
      );
    }
    return NextResponse.json({
      ok: true,
      offerId,
      environment: ebayEnvironment(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "eBay would not take the draft." },
      { status: 502 },
    );
  }
}
