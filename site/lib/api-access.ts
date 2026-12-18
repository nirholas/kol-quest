/**
 * Who gets /api/* without paying.
 *
 * 1. A signed-in user, on a session the server has looked up (better-auth getSession).
 *    A cookie that merely exists is not enough: anyone can send one.
 * 2. A visitor browsing the site, holding a visitor pass: an HMAC-signed, HttpOnly cookie
 *    that middleware sets on page loads and that expires after 30 minutes. It cannot be
 *    forged without the server's secret. It is what keeps the public pages working, since
 *    they load their data from /api/* in the browser.
 *
 * Nothing here trusts Origin, Referer, Sec-Fetch-Site, Host or X-Forwarded-* headers:
 * any HTTP client can set those.
 *
 * Honest limit of (2): any client that loads a page receives a pass, exactly as a browser
 * does, so a scraper written for this site can read the same data the pages show. The
 * pass stops generic API clients and spoofed headers, not a determined scraper. Set
 * SITE_VISITOR_PASS=off to require sign-in or payment for every API request.
 */

import type { GateResult, PaymentGate } from "./x402-gate.ts";

export const SITE_PASS_COOKIE = "kq_site_pass";
export const SITE_PASS_TTL_SECONDS = 30 * 60;
const MIN_SECRET_LENGTH = 32;

type Env = Record<string, string | undefined>;

/** The key visitor passes are signed with, or null when passes are off or no secret is set. */
export function sitePassSecret(env: Env = process.env): string | null {
  if ((env.SITE_VISITOR_PASS ?? "").toLowerCase() === "off") return null;
  const secret = env.SITE_PASS_SECRET || env.BETTER_AUTH_SECRET || env.AUTH_SECRET || "";
  return secret.length >= MIN_SECRET_LENGTH ? secret : null;
}

function base64url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function hmac(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(`kol-quest site pass\0${secret}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return base64url(new Uint8Array(signature));
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** A new pass: `v1.<expires>.<random>.<hmac>`. */
export async function issueSitePass(secret: string, nowMs: number = Date.now()): Promise<{ value: string; expires: number }> {
  const expires = Math.floor(nowMs / 1000) + SITE_PASS_TTL_SECONDS;
  const id = base64url(crypto.getRandomValues(new Uint8Array(12)));
  const body = `v1.${expires}.${id}`;
  return { value: `${body}.${await hmac(secret, body)}`, expires };
}

/** Seconds left on a valid pass, or 0 when the pass is missing, forged or expired. */
export async function sitePassSecondsLeft(value: string | null | undefined, secret: string | null, nowMs: number = Date.now()): Promise<number> {
  if (!value || !secret) return 0;
  const parts = value.split(".");
  if (parts.length !== 4 || parts[0] !== "v1" || !/^\d{1,12}$/.test(parts[1])) return 0;
  const expected = await hmac(secret, parts.slice(0, 3).join("."));
  if (!constantTimeEqual(parts[3], expected)) return 0;
  const left = Number(parts[1]) - Math.floor(nowMs / 1000);
  return left > 0 && left <= SITE_PASS_TTL_SECONDS ? left : 0;
}

/** Reads one cookie from a Cookie header. */
export function readCookie(headers: Headers, name: string): string | null {
  const header = headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return null;
}

/** Set-Cookie value for a pass. Path=/api so it only travels with API calls. */
export function sitePassCookie(value: string, secure: boolean): string {
  return `${SITE_PASS_COOKIE}=${value}; Path=/api; Max-Age=${SITE_PASS_TTL_SECONDS}; HttpOnly; SameSite=Strict${secure ? "; Secure" : ""}`;
}

export interface AccessDeps {
  /** Server-side session lookup. Must return false for a cookie the server did not issue. */
  hasValidSession(request: Request): Promise<boolean>;
  sitePassSecret: string | null;
  now?: () => number;
}

export type FreeAccess = "session" | "site-pass" | null;

/** Why this request may use /api/* without paying, or null when it must pay. */
export async function freeAccess(request: Request, deps: AccessDeps): Promise<FreeAccess> {
  const now = deps.now ?? Date.now;
  if ((await sitePassSecondsLeft(readCookie(request.headers, SITE_PASS_COOKIE), deps.sitePassSecret, now())) > 0) return "site-pass";
  try {
    if (await deps.hasValidSession(request)) return "session";
  } catch (error) {
    console.error("[api-access] session lookup failed:", error);
  }
  return null;
}

export type ApiDecision =
  | { kind: "preflight" }
  | { kind: "free"; via: "session" | "site-pass" }
  | GateResult;

/**
 * Everything middleware decides for a gated /api/* request: a CORS preflight, free access
 * (validated session or visitor pass), or the x402 gate's answer.
 */
export async function decideApiRequest(request: Request, publicUrl: string, deps: AccessDeps & { gate: PaymentGate }): Promise<ApiDecision> {
  if (request.method === "OPTIONS") return { kind: "preflight" };
  const via = await freeAccess(request, deps);
  if (via) return { kind: "free", via };
  return deps.gate.handle(request, publicUrl);
}
