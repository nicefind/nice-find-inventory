import { NextResponse } from "next/server";
import { ensureLocationKey } from "../../../../lib/ebay";

// POST /api/ebay/location — create the "Adelaide" inventory location on
// eBay (used as the item location for listings), or say it already exists.
// The draft flow calls this itself when EBAY_LOCATION_KEY is not set, so
// Mitch normally never needs this route — it is here for setup checks and
// for the README's step-by-step.
export async function POST() {
  try {
    const locationKey = await ensureLocationKey();
    return NextResponse.json({ ok: true, locationKey });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not create the eBay location." },
      { status: 502 },
    );
  }
}
