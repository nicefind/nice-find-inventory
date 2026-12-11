import { NextRequest, NextResponse } from "next/server";
import { buildAuthUrl, isEbayConfigured, signState } from "../../../../lib/ebay";

// GET /api/ebay/auth — start the eBay sign-in (authorization-code flow).
// Mitch signs in on eBay's own page; eBay sends him back to /api/ebay/callback.
// Behind the app's passcode gate (middleware) — only someone logged into the
// app can start the flow.
//
// The `state` is a signed, time-limited token (see signState in lib/ebay) —
// no cookie is set, so the flow works no matter which browser or app the
// sign-in opens in. The callback verifies the signature and expiry.
export async function GET(_req: NextRequest) {
  if (!isEbayConfigured()) {
    return new NextResponse(
      "eBay isn't set up yet. Add EBAY_CLIENT_ID, EBAY_CLIENT_SECRET and EBAY_RU_NAME in Vercel env vars (see README, “eBay listing”), then redeploy.",
      { status: 500, headers: { "Content-Type": "text/plain" } },
    );
  }
  return NextResponse.redirect(buildAuthUrl(signState()));
}
