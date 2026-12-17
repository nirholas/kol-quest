import { test } from "node:test";
import assert from "node:assert/strict";
import { isSameOriginRequest, isX402GatedRoute } from "../lib/x402.ts";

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

test("requests from the site's own pages are recognised with or without an Origin header", () => {
  const site = "https://kol.quest";
  assert.equal(isSameOriginRequest(new Headers({ origin: site }), site), true);
  assert.equal(isSameOriginRequest(new Headers({ "sec-fetch-site": "same-origin" }), site), true);
});

test("other callers are not treated as the site", () => {
  const site = "https://kol.quest";
  assert.equal(isSameOriginRequest(new Headers(), site), false);
  assert.equal(isSameOriginRequest(new Headers({ "sec-fetch-site": "cross-site" }), site), false);
  assert.equal(isSameOriginRequest(new Headers({ origin: "https://other.example", "sec-fetch-site": "same-origin" }), site), false);
});
