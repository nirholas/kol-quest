/**
 * x402 payment configuration for KolQuest API routes.
 *
 * Every /api/* route is gated: $0.01 USDC per request, x402 v2, `exact` scheme. Any new
 * route under /api/ is gated without further changes. Exemptions are listed in
 * X402_FREE_PREFIXES below. Free access for the site's own visitors is decided in
 * lib/api-access.ts (a validated sign-in session or a signed visitor pass), never from
 * request headers such as Origin or Sec-Fetch-Site.
 *
 * Configuration (all read from the environment; see MAINNET.md):
 *  - X402_PAY_TO           USDC recipient. Required, no default. (X402_PAYMENT_ADDRESS is
 *                          accepted as the older name.)
 *  - X402_NETWORK          eip155:8453 (Base mainnet) or eip155:84532 (Base Sepolia).
 *                          Required, so mainnet is never switched on by accident.
 *  - X402_FACILITATOR_URL  Facilitator that verifies and settles. Required on Base mainnet;
 *                          on Base Sepolia it defaults to https://x402.org/facilitator.
 *  - X402_ENABLED=false    turns the gate off (self-hosted installs).
 *
 * If anything is missing, paid routes answer 503 and say what is missing. They never
 * fall back to a built-in payee.
 */

export const X402_ENABLED = process.env.X402_ENABLED !== "false";

/** Price of one API request. */
export const X402_PRICE = "$0.01";
/** The same price in USDC atomic units (6 decimals). */
export const X402_PRICE_ATOMIC = "10000";
/** How long a signed payment stays valid (checklist §3.5: keep it small). */
export const X402_MAX_TIMEOUT_SECONDS = 60;

/** Testnet facilitator. It settles testnets only. */
export const TESTNET_FACILITATOR_URL = "https://x402.org/facilitator";

export interface X402NetworkInfo {
  label: string;
  mainnet: boolean;
  chainId: number;
  /** Circle USDC on this chain. */
  usdc: `0x${string}`;
  /** EIP-712 domain of that USDC contract, read from the chain. */
  eip712: { name: string; version: string };
}

/** Networks this site can charge on. USDC domains verified on chain 2026-12-18. */
export const X402_NETWORKS: Record<string, X402NetworkInfo> = {
  "eip155:8453": {
    label: "Base",
    mainnet: true,
    chainId: 8453,
    usdc: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    eip712: { name: "USD Coin", version: "2" },
  },
  "eip155:84532": {
    label: "Base Sepolia",
    mainnet: false,
    chainId: 84532,
    usdc: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
    eip712: { name: "USDC", version: "2" },
  },
};

export type X402Network = `${string}:${string}`;

export interface X402Config {
  enabled: boolean;
  /** True when every required setting is present and valid. */
  ready: boolean;
  /** What is missing or wrong, for logs and the 503 body. Empty when ready. */
  problems: string[];
  payTo: `0x${string}` | null;
  network: X402Network | null;
  networkInfo: X402NetworkInfo | null;
  facilitatorUrl: string | null;
}

type Env = Record<string, string | undefined>;

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const ZERO_ADDRESS = /^0x0{40}$/i;

/** Reads and checks the x402 settings. Never invents a payee, network or facilitator for mainnet. */
export function readX402Config(env: Env = process.env): X402Config {
  const enabled = env.X402_ENABLED !== "false";
  const problems: string[] = [];

  const rawPayTo = (env.X402_PAY_TO || env.X402_PAYMENT_ADDRESS || "").trim();
  let payTo: `0x${string}` | null = null;
  if (!rawPayTo) problems.push("X402_PAY_TO is not set");
  else if (!ADDRESS.test(rawPayTo) || ZERO_ADDRESS.test(rawPayTo)) problems.push("X402_PAY_TO is not a valid EVM address");
  else payTo = rawPayTo as `0x${string}`;

  const rawNetwork = (env.X402_NETWORK || "").trim();
  let network: X402Network | null = null;
  let networkInfo: X402NetworkInfo | null = null;
  if (!rawNetwork) problems.push("X402_NETWORK is not set (eip155:8453 for Base mainnet, eip155:84532 for Base Sepolia)");
  else if (!X402_NETWORKS[rawNetwork]) problems.push(`X402_NETWORK ${rawNetwork} is not supported (use eip155:8453 or eip155:84532)`);
  else {
    network = rawNetwork as X402Network;
    networkInfo = X402_NETWORKS[rawNetwork];
  }

  let facilitatorUrl: string | null = null;
  const rawFacilitator = (env.X402_FACILITATOR_URL || "").trim();
  if (rawFacilitator) {
    try {
      const url = new URL(rawFacilitator);
      if (url.protocol !== "https:" && !(url.protocol === "http:" && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname))) {
        problems.push("X402_FACILITATOR_URL must use https");
      } else {
        facilitatorUrl = rawFacilitator.replace(/\/$/, "");
      }
    } catch {
      problems.push("X402_FACILITATOR_URL is not a valid URL");
    }
  } else if (networkInfo && !networkInfo.mainnet) {
    facilitatorUrl = TESTNET_FACILITATOR_URL;
  } else if (networkInfo?.mainnet) {
    problems.push("X402_FACILITATOR_URL is not set (required on mainnet: x402.org settles testnets only)");
  }
  if (networkInfo?.mainnet && facilitatorUrl === TESTNET_FACILITATOR_URL) {
    problems.push("X402_FACILITATOR_URL points at the testnet-only x402.org facilitator; mainnet needs one that settles eip155:8453");
  }

  return {
    enabled,
    ready: enabled && problems.length === 0,
    problems: enabled ? problems : [],
    payTo,
    network,
    networkInfo,
    facilitatorUrl,
  };
}

/**
 * Route prefixes that are exempt from x402 gating: infrastructure, auth, or internal
 * endpoints that must remain free. Each one is checked by its own handler where needed.
 *
 * DO NOT add feature/data routes here; they should be gated.
 */
export const X402_FREE_PREFIXES: string[] = [
  "/api/auth", // Better-Auth endpoints (auth itself cannot require payment)
  "/api/health", // infra health-check probe
  "/api/openapi.json", // OpenAPI spec for agent discoverability
  "/api/admin", // session + role checked in each handler
  "/api/cron", // CRON_SECRET bearer token checked in each handler
  "/api/cache", // admin-only at handler level
  "/api/trades/ingest", // INGEST_SECRET checked in the handler
  "/api/discovery", // x402 discovery: must be freely readable
  "/api/og", // Open Graph share image: link previews and crawlers cannot pay
];

/** Returns true if the given pathname should be gated by x402. */
export function isX402GatedRoute(pathname: string, enabled: boolean = X402_ENABLED): boolean {
  if (!enabled) return false;
  if (!pathname.startsWith("/api/")) return false;
  // Whole path segments only: "/api/auth" exempts /api/auth/* but not /api/authors.
  return !X402_FREE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}
