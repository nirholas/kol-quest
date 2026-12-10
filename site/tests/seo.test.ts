import { test } from "node:test";
import assert from "node:assert/strict";
import { pageMetadata } from "../lib/seo.ts";

const meta = pageMetadata({
  title: "Leaderboard",
  description: "Multi-source KOL wallet leaderboard.",
  path: "/leaderboard",
});

test("canonical points at the page itself, not the home page", () => {
  assert.deepEqual(meta.alternates, { canonical: "/leaderboard" });
});

test("title is the page part only, so the layout template adds the brand once", () => {
  assert.equal(meta.title, "Leaderboard");
});

test("Open Graph and Twitter tags describe this page and carry the share image", () => {
  const og = meta.openGraph as { title: string; description: string; url: string; images: { url: string }[] };
  assert.equal(og.title, "Leaderboard | KolQuest");
  assert.equal(og.description, "Multi-source KOL wallet leaderboard.");
  assert.equal(og.url, "/leaderboard");
  assert.equal(og.images[0].url, "/api/og");
  const tw = meta.twitter as { card: string; images: string[] };
  assert.equal(tw.card, "summary_large_image");
  assert.deepEqual(tw.images, ["/api/og"]);
});
