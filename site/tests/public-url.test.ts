import { test } from "node:test";
import assert from "node:assert/strict";
import { publicRequestUrl } from "../lib/public-url.ts";

const ENV = { NEXT_PUBLIC_URL: "https://kol.quest", BETTER_AUTH_TRUSTED_ORIGINS: "https://kol.quest,https://www.kol.quest" };

// What the Next.js server inside Cloud Run sees for a request that came through the
// Cloudflare Worker (deploy/cloudflare-proxy/worker.js sets X-Forwarded-Host and
// X-Forwarded-Proto): req.url carries the container's own hostname and port.
const INTERNAL = "https://localhost:8080/api/trades?limit=5";

test("a request through the proxy is described by the public URL, not the container's", () => {
  const headers = new Headers({ "x-forwarded-host": "kol.quest", "x-forwarded-proto": "https", host: "localhost:8080" });
  assert.equal(publicRequestUrl(INTERNAL, headers, ENV), "https://kol.quest/api/trades?limit=5");
});

test("www.kol.quest is a configured public host and is kept", () => {
  const headers = new Headers({ "x-forwarded-host": "www.kol.quest", "x-forwarded-proto": "https" });
  assert.equal(publicRequestUrl(INTERNAL, headers, ENV), "https://www.kol.quest/api/trades?limit=5");
});

test("an arbitrary forwarded host is never trusted: the configured URL is used", () => {
  const headers = new Headers({ "x-forwarded-host": "evil.example", "x-forwarded-proto": "https" });
  assert.equal(publicRequestUrl(INTERNAL, headers, ENV), "https://kol.quest/api/trades?limit=5");
});

test("a request with no forwarded headers falls back to the configured URL", () => {
  assert.equal(publicRequestUrl(INTERNAL, new Headers({ host: "evil.example" }), ENV), "https://kol.quest/api/trades?limit=5");
});

test("with nothing configured the production site URL is the fallback", () => {
  assert.equal(publicRequestUrl(INTERNAL, new Headers(), {}), "https://kol.quest/api/trades?limit=5");
});

test("a forwarded protocol other than http or https is ignored", () => {
  const headers = new Headers({ "x-forwarded-host": "kol.quest", "x-forwarded-proto": "javascript" });
  assert.equal(publicRequestUrl(INTERNAL, headers, ENV), "https://kol.quest/api/trades?limit=5");
});

test("only the first value of a multi-hop forwarded header is used", () => {
  const headers = new Headers({ "x-forwarded-host": "kol.quest, evil.example", "x-forwarded-proto": "https, http" });
  assert.equal(publicRequestUrl(INTERNAL, headers, ENV), "https://kol.quest/api/trades?limit=5");
});

test("a local self-hosted app keeps its own configured origin", () => {
  const env = { NEXT_PUBLIC_URL: "http://localhost:3000" };
  assert.equal(publicRequestUrl("http://localhost:3000/api/trades", new Headers(), env), "http://localhost:3000/api/trades");
});
