import { NextRequest, NextResponse } from "next/server";
import { publicOrigin, publicRequestUrl } from "@/lib/public-url";
import { readX402Config, isX402GatedRoute } from "@/lib/x402";
import { createPaymentGate, PAYMENT_CORS_HEADERS } from "@/lib/x402-gate";
import { decideApiRequest, issueSitePass, readCookie, SITE_PASS_COOKIE, SITE_PASS_TTL_SECONDS, sitePassCookie, sitePassSecondsLeft, sitePassSecret } from "@/lib/api-access";
import { hasValidSession } from "@/lib/session-check";
// The x402 gate covers every /api/* route; exemptions are in X402_FREE_PREFIXES (lib/x402.ts).

const x402Config = readX402Config();
if (x402Config.enabled && !x402Config.ready) {
  console.error(`[x402] paid API routes will answer 503 until configured: ${x402Config.problems.join("; ")}`);
}
const paymentGate = createPaymentGate(x402Config);
const passSecret = sitePassSecret();
const secureCookies = process.env.NODE_ENV === "production";

async function withSitePass(request: NextRequest, response: NextResponse): Promise<NextResponse> {
  if (!passSecret) return response;
  const left = await sitePassSecondsLeft(readCookie(request.headers, SITE_PASS_COOKIE), passSecret);
  if (left > SITE_PASS_TTL_SECONDS / 2) return response;
  const pass = await issueSitePass(passSecret);
  response.headers.append("Set-Cookie", sitePassCookie(pass.value, secureCookies));
  return response;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // --- UI auth gates: a validated session, not just a cookie ---
  if (pathname.startsWith("/submit") || pathname.startsWith("/admin") || pathname.startsWith("/monitor")) {
    if (!(await hasValidSession(request).catch(() => false))) {
      const url = new URL("/auth", publicOrigin(request.headers));
      url.searchParams.set("redirect", pathname);
      return NextResponse.redirect(url);
    }
    return withSitePass(request, NextResponse.next());
  }

  // --- Pages: hand the visitor a signed pass so the page's own /api calls work ---
  if (!pathname.startsWith("/api/")) {
    return withSitePass(request, NextResponse.next());
  }

  // --- x402 payment gate for data API routes ---
  if (!isX402GatedRoute(pathname, x402Config.enabled)) return NextResponse.next();
  // request.url holds the server's own host behind the proxy; the payment requirement's
  // `resource` must name the public URL the buyer used.
  const decision = await decideApiRequest(request, publicRequestUrl(request.url, request.headers), {
    hasValidSession,
    sitePassSecret: passSecret,
    gate: paymentGate,
  });
  if (decision.kind === "preflight") return new NextResponse(null, { status: 204, headers: PAYMENT_CORS_HEADERS });
  // A page left open keeps polling; renewing the pass at half-life keeps it working.
  if (decision.kind === "free") return decision.via === "site-pass" ? withSitePass(request, NextResponse.next()) : NextResponse.next();
  if (decision.kind === "respond") return decision.response;
  const response = NextResponse.next();
  for (const [name, value] of Object.entries(decision.headers)) response.headers.set(name, value);
  return response;
}

// Next.js 16 proxy (formerly middleware). It always runs on the Node.js runtime, which
// the session check needs: it reads the database through better-auth.
export const config = {
  matcher: [
    // Every page (for the visitor pass and the UI auth gates) and every API route.
    // Static files and Next.js internals are left out.
    "/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico|txt|xml|json|webmanifest|woff2?)$).*)",
    "/api/:path*",
  ],
};
