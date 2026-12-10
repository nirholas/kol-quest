import { test } from "node:test";
import assert from "node:assert/strict";
import { isX402GatedRoute } from "../lib/x402.ts";

test("data routes under /api stay behind the x402 gate", () => {
  assert.equal(isX402GatedRoute("/api/trades"), true);
  assert.equal(isX402GatedRoute("/api/leaderboard"), true);
});

test("the Open Graph image is public so link previews and crawlers can fetch it", () => {
  assert.equal(isX402GatedRoute("/api/og"), false);
});

test("infrastructure routes stay free", () => {
  assert.equal(isX402GatedRoute("/api/health"), false);
  assert.equal(isX402GatedRoute("/api/openapi.json"), false);
  assert.equal(isX402GatedRoute("/api/discovery/resources"), false);
});

test("pages outside /api are never gated", () => {
  assert.equal(isX402GatedRoute("/leaderboard"), false);
});
