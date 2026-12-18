import { test } from "node:test";
import assert from "node:assert/strict";
import { isX402GatedRoute } from "../lib/x402.ts";

test("data routes under /api stay behind the x402 gate", () => {
  assert.equal(isX402GatedRoute("/api/trades", true), true);
  assert.equal(isX402GatedRoute("/api/leaderboard", true), true);
});

test("the Open Graph image is public so link previews and crawlers can fetch it", () => {
  assert.equal(isX402GatedRoute("/api/og", true), false);
});

test("infrastructure routes stay free", () => {
  assert.equal(isX402GatedRoute("/api/health", true), false);
  assert.equal(isX402GatedRoute("/api/openapi.json", true), false);
  assert.equal(isX402GatedRoute("/api/discovery/resources", true), false);
  assert.equal(isX402GatedRoute("/api/auth/get-session", true), false);
});

test("a free prefix exempts whole path segments only", () => {
  assert.equal(isX402GatedRoute("/api/authors", true), true);
  assert.equal(isX402GatedRoute("/api/healthy-wallets", true), true);
  assert.equal(isX402GatedRoute("/api/trades/ingested", true), true);
});

test("pages outside /api are never gated", () => {
  assert.equal(isX402GatedRoute("/leaderboard", true), false);
});

test("X402_ENABLED=false turns the gate off", () => {
  assert.equal(isX402GatedRoute("/api/trades", false), false);
});
