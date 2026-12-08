import { NextRequest, NextResponse } from "next/server";
import { getListingFees } from "../../../../lib/ebay";

// GET /api/ebay/fees?offerId=… — what eBay would charge for a draft offer.
// Read-only: it does not list anything.
export async function GET(req: NextRequest) {
  const offerId = req.nextUrl.searchParams.get("offerId") || "";
  if (!offerId) {
    return NextResponse.json({ error: "No offer ID was sent." }, { status: 400 });
  }
  try {
    const fees = await getListingFees(offerId);
    return NextResponse.json({ fees });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not get the fees from eBay." },
      { status: 502 },
    );
  }
}
