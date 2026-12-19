/**
 * The x402 v2 payment gate for /api/*, built on x402HTTPResourceServer from @x402/core.
 *
 * It works on standard Request/Response objects, so proxy.ts (Next.js middleware) and the tests run the
 * same code. What it adds on top of the SDK (docs/x402-correctness.md in nirholas/agenti):
 *  - v2 only: a version 1 payload or an X-PAYMENT header gets 402 `invalid_x402_version`.
 *  - A 16 KB cap on PAYMENT-SIGNATURE (431 above it).
 *  - One payment, one response: an in-memory set keyed by (network, asset, from, nonce)
 *    refuses a payload that is already settled or being settled, so a replay or a burst
 *    of the same payload yields exactly one success.
 *  - The authorization window is checked before the facilitator is asked: expired,
 *    not yet valid, or valid for longer than maxTimeoutSeconds plus 30 s.
 *  - Fail closed: no payee, no facilitator, or a facilitator that cannot settle the
 *    network means 503, a failed or pending settlement means 402, and in every one of
 *    those cases the route handler never runs.
 *
 * Order of work: verify, settle, then let the request through to the route handler.
 * Middleware cannot see the handler's response, so a buyer whose request then fails in
 * the handler (a 404 for an unknown wallet, an upstream outage) has still paid. That is
 * the same order @x402/next's paymentProxy uses; per-route withX402 would fix it.
 */
import {
  HTTPFacilitatorClient,
  x402HTTPResourceServer,
  x402ResourceServer,
  type FacilitatorClient,
  type HTTPAdapter,
  type HTTPRequestContext,
  type HTTPResponseInstructions,
} from "@x402/core/server";
import { decodePaymentRequiredHeader, decodePaymentSignatureHeader, encodePaymentRequiredHeader } from "@x402/core/http";
import { ExactEvmScheme } from "@x402/evm/exact/server";
import { X402_MAX_TIMEOUT_SECONDS, X402_PRICE, type X402Config } from "./x402.ts";

export const MAX_PAYMENT_HEADER_BYTES = 16 * 1024;
/** Extra seconds allowed on validBefore beyond maxTimeoutSeconds, for clock skew. */
export const VALID_BEFORE_SLACK_SECONDS = 30;
const FACILITATOR_RETRY_MS = 60_000;

/** CORS so a buyer in a browser on another origin can read the 402 and pay. No credentials. */
export const PAYMENT_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "PAYMENT-SIGNATURE, Content-Type",
  "Access-Control-Expose-Headers": "PAYMENT-REQUIRED, PAYMENT-RESPONSE",
  "Access-Control-Max-Age": "600",
};

export type GateResult =
  /** Payment settled: let the request through and add these headers to the response. */
  | { kind: "continue"; headers: Record<string, string> }
  /** Answer with this response; the route handler does not run. */
  | { kind: "respond"; response: Response };

export interface PaymentGateOptions {
  /** Facilitator client; defaults to HTTPFacilitatorClient on config.facilitatorUrl. */
  facilitator?: FacilitatorClient;
  /** Clock in milliseconds, for tests. */
  now?: () => number;
}

export interface PaymentGate {
  /** `publicUrl` is the URL the buyer used; it goes into the payment requirement's `resource`. */
  handle(request: Request, publicUrl: string): Promise<GateResult>;
}

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...PAYMENT_CORS_HEADERS, ...headers },
  });
}

function toResponse(instructions: HTTPResponseInstructions): Response {
  const headers: Record<string, string> = { ...PAYMENT_CORS_HEADERS, ...instructions.headers };
  const body = typeof instructions.body === "string" ? instructions.body : JSON.stringify(instructions.body ?? {});
  if (!headers["Content-Type"]) headers["Content-Type"] = "application/json";
  return new Response(body, { status: instructions.status, headers });
}

/** Adapter from a standard Request to the SDK's HTTPAdapter. */
class RequestAdapter implements HTTPAdapter {
  private readonly request: Request;
  private readonly url: URL;
  private readonly publicUrl: string;

  constructor(request: Request, publicUrl: string) {
    this.request = request;
    this.url = new URL(request.url);
    this.publicUrl = publicUrl;
  }
  getHeader(name: string) {
    return this.request.headers.get(name) ?? undefined;
  }
  getMethod() {
    return this.request.method;
  }
  getPath() {
    return this.url.pathname;
  }
  getUrl() {
    return this.publicUrl;
  }
  // Every gated route is a JSON API, so a browser gets the JSON 402 too, not an HTML paywall.
  getAcceptHeader() {
    return "application/json";
  }
  getUserAgent() {
    return this.request.headers.get("user-agent") ?? "";
  }
  getQueryParams() {
    const params: Record<string, string | string[]> = {};
    for (const key of new Set(this.url.searchParams.keys())) {
      const all = this.url.searchParams.getAll(key);
      params[key] = all.length === 1 ? all[0] : all;
    }
    return params;
  }
  getQueryParam(name: string) {
    const all = this.url.searchParams.getAll(name);
    if (all.length === 0) return undefined;
    return all.length === 1 ? all[0] : all;
  }
  async getBody() {
    try {
      return await this.request.clone().json();
    } catch {
      return undefined;
    }
  }
}

interface Authorization {
  from?: unknown;
  nonce?: unknown;
  validAfter?: unknown;
  validBefore?: unknown;
}

interface DecodedPayment {
  x402Version?: unknown;
  accepted?: { network?: unknown; asset?: unknown };
  payload?: { authorization?: Authorization; permit2Authorization?: Authorization; signature?: unknown };
}

/** Key that identifies one signed payment: EIP-3009 (from, nonce), else the signature. */
export function paymentKey(payment: DecodedPayment): string | null {
  const auth = payment.payload?.authorization ?? payment.payload?.permit2Authorization;
  const network = String(payment.accepted?.network ?? "");
  const asset = String(payment.accepted?.asset ?? "").toLowerCase();
  if (auth && typeof auth.from === "string" && (typeof auth.nonce === "string" || typeof auth.nonce === "number")) {
    return `${network}|${asset}|${auth.from.toLowerCase()}|${String(auth.nonce).toLowerCase()}`;
  }
  if (typeof payment.payload?.signature === "string") return `${network}|sig|${payment.payload.signature.toLowerCase()}`;
  return null;
}

/**
 * Payments that are settled or being settled. In memory, so it covers one server process;
 * Render's free plan runs one. Several instances need a shared store (Redis) here.
 */
export class PaymentReplayGuard {
  private readonly entries = new Map<string, number>();
  private readonly now: () => number;
  private readonly maxEntries: number;

  constructor(now: () => number = Date.now, maxEntries = 100_000) {
    this.now = now;
    this.maxEntries = maxEntries;
  }

  isBusy(key: string): boolean {
    const expires = this.entries.get(key);
    if (expires === undefined) return false;
    if (expires <= this.now()) {
      this.entries.delete(key);
      return false;
    }
    return true;
  }

  /** Synchronous check-and-set: true for the first caller only. */
  claim(key: string, ttlMs: number): boolean {
    if (this.isBusy(key)) return false;
    this.hold(key, ttlMs);
    return true;
  }

  hold(key: string, ttlMs: number): void {
    this.entries.delete(key);
    this.entries.set(key, this.now() + ttlMs);
    if (this.entries.size > this.maxEntries) this.prune();
  }

  release(key: string): void {
    this.entries.delete(key);
  }

  private prune(): void {
    const now = this.now();
    for (const [key, expires] of this.entries) if (expires <= now) this.entries.delete(key);
    // Still full of live entries: drop the oldest. Their authorizations have expired or
    // are about to, and the facilitator refuses a used nonce in any case.
    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.entries.delete(oldest);
    }
  }
}

function asSeconds(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && /^\d+$/.test(value)) return Number(value);
  return null;
}

/** Builds the gate. With an incomplete config every paid request gets 503 and nothing is charged. */
export function createPaymentGate(config: X402Config, options: PaymentGateOptions = {}): PaymentGate {
  const now = options.now ?? Date.now;

  if (!config.ready || !config.payTo || !config.network || !config.facilitatorUrl) {
    return {
      async handle() {
        return {
          kind: "respond",
          response: json(503, {
            error: "payments_not_configured",
            detail: "This server has no complete x402 configuration, so paid API requests are refused. Nothing was charged.",
          }),
        };
      },
    };
  }

  const facilitator = options.facilitator ?? new HTTPFacilitatorClient({ url: config.facilitatorUrl });
  const resourceServer = new x402ResourceServer(facilitator).register(config.network, new ExactEvmScheme());
  const httpServer = new x402HTTPResourceServer(resourceServer, {
    "/api/*": {
      accepts: {
        scheme: "exact",
        price: X402_PRICE,
        network: config.network,
        payTo: config.payTo,
        maxTimeoutSeconds: X402_MAX_TIMEOUT_SECONDS,
      },
      description: "KolQuest wallet intelligence API",
      mimeType: "application/json",
    },
  });
  const guard = new PaymentReplayGuard(now);
  const facilitatorUrl = config.facilitatorUrl;
  const network = config.network;

  let ready: Promise<boolean> | null = null;
  let failedAt = Number.NEGATIVE_INFINITY;
  /** Fetches /supported once; after a failure, retries at most once a minute. */
  function ensureFacilitator(): Promise<boolean> {
    if (!ready && now() - failedAt >= FACILITATOR_RETRY_MS) {
      ready = httpServer.initialize().then(
        () => true,
        (error: unknown) => {
          console.error(`[x402] facilitator ${facilitatorUrl} cannot settle ${network}:`, error);
          ready = null;
          failedAt = now();
          return false;
        },
      );
    }
    return ready ?? Promise.resolve(false);
  }

  function contextFor(request: Request, publicUrl: string, paymentHeader: string | undefined): HTTPRequestContext {
    const adapter = new RequestAdapter(request, publicUrl);
    const path = adapter.getPath();
    let decodedPath = path;
    try {
      decodedPath = decodeURIComponent(path);
    } catch {
      // keep the raw path
    }
    return { adapter, path, decodedPath, method: request.method, paymentHeader };
  }

  /** The route's 402 with `error` set to `reason`. */
  async function refuse(request: Request, publicUrl: string, reason: string): Promise<Response> {
    // The SDK reads the payment from the request's headers, so ask for the terms without them.
    const bareHeaders = new Headers(request.headers);
    bareHeaders.delete("payment-signature");
    bareHeaders.delete("x-payment");
    const bare = new Request(request.url, { method: request.method, headers: bareHeaders });
    const result = await httpServer.processHTTPRequest(contextFor(bare, publicUrl, undefined));
    if (result.type !== "payment-error") return json(402, { error: reason });
    const headers = { ...result.response.headers };
    const encoded = headers["PAYMENT-REQUIRED"];
    if (encoded) headers["PAYMENT-REQUIRED"] = encodePaymentRequiredHeader({ ...decodePaymentRequiredHeader(encoded), error: reason });
    return toResponse({ ...result.response, headers, body: { error: reason } });
  }

  return {
    async handle(request, publicUrl) {
      const signature = request.headers.get("payment-signature");
      const legacy = request.headers.get("x-payment");

      if ((signature?.length ?? 0) > MAX_PAYMENT_HEADER_BYTES || (legacy?.length ?? 0) > MAX_PAYMENT_HEADER_BYTES) {
        return { kind: "respond", response: json(431, { error: "payment_header_too_large" }) };
      }
      if (!(await ensureFacilitator())) {
        return {
          kind: "respond",
          response: json(
            503,
            { error: "facilitator_unavailable", detail: "Payments cannot be verified right now. Nothing was charged; retry later." },
            { "Retry-After": String(FACILITATOR_RETRY_MS / 1000) },
          ),
        };
      }

      if (!signature && legacy) {
        return { kind: "respond", response: await refuse(request, publicUrl, "invalid_x402_version") };
      }

      let decoded: DecodedPayment | null = null;
      if (signature) {
        try {
          decoded = decodePaymentSignatureHeader(signature) as DecodedPayment;
        } catch {
          return { kind: "respond", response: await refuse(request, publicUrl, "invalid_payload") };
        }
        if (!decoded || typeof decoded !== "object") {
          return { kind: "respond", response: await refuse(request, publicUrl, "invalid_payload") };
        }
        if (decoded.x402Version !== 2) {
          return { kind: "respond", response: await refuse(request, publicUrl, "invalid_x402_version") };
        }

        const auth = decoded.payload?.authorization ?? decoded.payload?.permit2Authorization;
        const nowSeconds = Math.floor(now() / 1000);
        const validBefore = asSeconds(auth?.validBefore);
        const validAfter = asSeconds(auth?.validAfter);
        if (validBefore !== null && (validBefore <= nowSeconds || validBefore > nowSeconds + X402_MAX_TIMEOUT_SECONDS + VALID_BEFORE_SLACK_SECONDS)) {
          return { kind: "respond", response: await refuse(request, publicUrl, "invalid_exact_evm_payload_authorization_valid_before") };
        }
        if (validAfter !== null && validAfter > nowSeconds) {
          return { kind: "respond", response: await refuse(request, publicUrl, "invalid_exact_evm_payload_authorization_valid_after") };
        }
        const key = paymentKey(decoded);
        if (key && guard.isBusy(key)) {
          return { kind: "respond", response: await refuse(request, publicUrl, "payment_already_used") };
        }
      }

      const context = contextFor(request, publicUrl, signature ?? undefined);
      let result;
      try {
        result = await httpServer.processHTTPRequest(context);
      } catch (error) {
        console.error("[x402] verification failed:", error);
        return { kind: "respond", response: json(502, { error: "facilitator_error", detail: "Nothing was charged." }) };
      }

      if (result.type === "no-payment-required") return { kind: "continue", headers: {} };
      if (result.type === "payment-error") return { kind: "respond", response: toResponse(result.response) };

      // Verified. Claim the payment before the first await so a concurrent copy is refused.
      const key = paymentKey(result.paymentPayload as DecodedPayment);
      const validBefore = asSeconds((result.paymentPayload as DecodedPayment).payload?.authorization?.validBefore);
      const holdMs = Math.max(0, (validBefore ?? 0) * 1000 - now()) + 120_000;
      if (key && !guard.claim(key, holdMs)) {
        await result.cancellationDispatcher.cancel({ reason: "settlement_preflight_failed" });
        return { kind: "respond", response: await refuse(request, publicUrl, "payment_already_used") };
      }

      let settled;
      try {
        settled = await httpServer.processSettlement(
          result.paymentPayload,
          result.paymentRequirements,
          result.declaredExtensions,
          { request: context, responseBody: Buffer.alloc(0), responseHeaders: {} },
          undefined,
          result.beforeHandlerSettlement,
        );
      } catch (error) {
        // The facilitator may have broadcast before failing: keep the claim so this payload
        // cannot be settled a second time, and release no content.
        console.error("[x402] settlement failed:", error);
        return { kind: "respond", response: json(502, { error: "settlement_error", detail: "Settlement did not complete; no content was released." }) };
      }

      if (!settled.success) {
        // settlement_pending carries a broadcast transaction: keep the claim so it is not paid twice.
        if (key && settled.errorReason !== "settlement_pending") guard.release(key);
        return { kind: "respond", response: toResponse(settled.response) };
      }

      return {
        kind: "continue",
        headers: { ...settled.headers, ...PAYMENT_CORS_HEADERS, "Cache-Control": "private, no-store" },
      };
    },
  };
}
