import { NextRequest, NextResponse } from "next/server";
import { ebayEnvironment, exchangeCodeForTokens, verifyState } from "../../../../lib/ebay";

// GET /api/ebay/callback — eBay sends Mitch back here after he signs in.
// Swaps the code for tokens and shows the refresh token to him ONCE, so he
// can save it as EBAY_REFRESH_TOKEN in Vercel env vars.
//
// This route is outside the passcode gate (see middleware) because eBay's
// redirect arrives as a fresh browser request; the signed `state` check
// below is what stops a forged callback. The token is never logged and is
// never stored in the repo or in Supabase.
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");

  if (!code) {
    return htmlPage(
      "eBay sign-in didn't finish",
      "eBay sent you back without a sign-in code. Go back to the app and tap <strong>Connect eBay</strong> again.",
      null,
    );
  }
  if (!state) {
    return htmlPage(
      "eBay sign-in didn't match",
      "The sign-in link was missing its marker. Go back to the app and tap <strong>Connect eBay</strong> again — a fresh tap, not an old tab.",
      null,
    );
  }
  const stateCheck = verifyState(state);
  if (stateCheck === "expired") {
    return htmlPage(
      "eBay sign-in link expired",
      "That sign-in link expired before it finished. Go back to the app, tap <strong>Connect eBay</strong> again, and complete the sign-in within the hour.",
      null,
    );
  }
  if (stateCheck !== "ok") {
    return htmlPage(
      "eBay sign-in didn't match",
      "That sign-in link didn't match the one this app started. Go back to the app and tap <strong>Connect eBay</strong> again — a fresh tap, not an old tab.",
      null,
    );
  }

  try {
    const { refreshToken, environment } = await exchangeCodeForTokens(code);
    const res = htmlPage(
      "eBay connected",
      `Connected to eBay (${environment === "sandbox" ? "sandbox — test listings only" : "production"}). ` +
        "Copy the token below and save it in Vercel as <strong>EBAY_REFRESH_TOKEN</strong>, then redeploy. " +
        "This page shows the token once only — if you lose it, connect eBay again.",
      refreshToken,
    );
    return res;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Something went wrong talking to eBay.";
    return htmlPage("eBay sign-in failed", esc(message), null);
  }
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function htmlPage(title: string, body: string, token: string | null): NextResponse {
  const tokenBlock = token
    ? `<p><label for="token" style="font-weight:700">Your eBay refresh token — save this now</label></p>
       <input id="token" readonly value="${esc(token)}" style="width:100%;padding:10px 12px;border:1px solid #e5e5e5;border-radius:8px;font-size:13px" onclick="this.select()" />
       <p style="margin-top:12px"><button onclick="navigator.clipboard.writeText(document.getElementById('token').value);this.textContent='✓ Copied'" style="border:1px solid #e5e5e5;background:#000;color:#fff;border-radius:8px;padding:10px 16px;font-weight:600;cursor:pointer">Copy token</button></p>`
    : "";
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>${esc(title)} — Nice Find</title></head>
<body style="margin:0;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;line-height:1.5;color:#000;background:#fff">
<main style="max-width:640px;margin:0 auto;padding:32px 16px">
<h1 style="font-size:24px;margin:0 0 8px">${esc(title)}</h1>
<p>${body}</p>
${tokenBlock}
<p style="margin-top:24px"><a href="/" style="color:#000;font-weight:600">← Back to Nice Find</a></p>
<p style="font-size:13px;color:#666">The token is only shown here. It is not stored in the app, the repo or the database — save it in Vercel env vars as EBAY_REFRESH_TOKEN and redeploy.</p>
</main></body></html>`;
  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
