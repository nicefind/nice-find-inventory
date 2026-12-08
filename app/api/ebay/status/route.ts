import { NextResponse } from "next/server";
import { ebayEnvironment, isEbayConfigured, listInventoryLocations } from "../../../../lib/ebay";

// GET /api/ebay/status — is eBay set up, and does the saved sign-in still work?
// Returns booleans only — never any secret. The app's eBay tab reads this.
export async function GET() {
  const environment = ebayEnvironment();
  if (!isEbayConfigured()) {
    return NextResponse.json({ configured: false, environment, connected: false });
  }
  if (!process.env.EBAY_REFRESH_TOKEN) {
    return NextResponse.json({
      configured: true,
      environment,
      connected: false,
      error: "No refresh token saved yet — tap “Connect eBay” and save the token it shows you as EBAY_REFRESH_TOKEN.",
    });
  }
  try {
    const locations = await listInventoryLocations();
    return NextResponse.json({
      configured: true,
      environment,
      connected: true,
      locationCount: locations.length,
    });
  } catch (err) {
    return NextResponse.json({
      configured: true,
      environment,
      connected: false,
      error: err instanceof Error ? err.message : "Could not reach eBay.",
    });
  }
}
