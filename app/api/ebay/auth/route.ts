import { NextRequest, NextResponse } from "next/server";
import { buildAuthUrl, isEbayConfigured } from "../../../../lib/ebay";

// GET /api/ebay/auth — start the eBay sign-in (authorization-code flow).
// Mitch signs in on eBay's own page; eBay sends him back to /api/ebay/callback.
// Behind the app's passcode gate (middleware) — only someone logged into the
// app can start the flow.
export async function GET(_req: NextRequest) {
  if (!isEbayConfigured()) {
    return new NextResponse(
      "eBay isn't set up yet. Add EBAY_CLIENT_ID, EBAY_CLIENT_SECRET and EBAY_RU_NAME in Vercel env vars (see README, “eBay listing”), then redeploy.",
      { status: 500, headers: { "Content-Type": "text/plain" } },
    );
  }
  const state = crypto.randomUUID();
  const res = NextResponse.redirect(buildAuthUrl(state));
  // One-time check so a sign-in link from someone else's session is refused.
  res.cookies.set("ebay_oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  return res;
}
