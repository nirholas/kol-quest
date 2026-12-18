/**
 * Attacks A1-A14 from docs/x402-correctness.md (nirholas/agenti) against the /api gate.
 *
 * Payments are real x402 v2 payloads signed with viem over the Base MAINNET USDC domain
 * ("USD Coin", version "2", chain 8453, 0x8335...2913). The facilitator is a local stand-in
 * that recovers those signatures for real, keeps EIP-3009 nonce state in memory and
 * returns a made-up transaction hash: nothing is broadcast.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { x402Client } from "@x402/core/client";
import { decodePaymentRequiredHeader, decodePaymentResponseHeader, encodePaymentSignatureHeader } from "@x402/core/http";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { verifyTypedData } from "viem";
import { readX402Config, X402_NETWORKS } from "../lib/x402.ts";
import { createPaymentGate, type GateResult } from "../lib/x402-gate.ts";
import { decideApiRequest, issueSitePass, SITE_PASS_COOKIE, SITE_PASS_TTL_SECONDS } from "../lib/api-access.ts";

const BASE = "eip155:8453";
const BASE_USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
// Fresh keys every run: no well-known (anvil) account is ever a payee.
const PAY_TO = privateKeyToAccount(generatePrivateKey()).address;
const ATTACKER = privateKeyToAccount(generatePrivateKey()).address;
const URL_A = "https://kol.quest/api/leaderboard";
const ENV = { X402_PAY_TO: PAY_TO, X402_NETWORK: BASE, X402_FACILITATOR_URL: "https://facilitator.example" };

const transferWithAuthorization = {
  TransferWithAuthorization: [
    { name: "from", type: "address" },
    { name: "to", type: "address" },
    { name: "value", type: "uint256" },
    { name: "validAfter", type: "uint256" },
    { name: "validBefore", type: "uint256" },
    { name: "nonce", type: "bytes32" },
  ],
} as const;

type Mode = "ok" | "fail" | "pending" | "throw" | "hang";

/** Facilitator stand-in with real signature checks and in-memory nonce state. */
class LocalFacilitator {
  mode: Mode = "ok";
  supportedUp = true;
  verifyCalls = 0;
  settlements: Array<{ from: string; to: string; value: string; asset: string; network: string }> = [];
  private used = new Set<string>();

  async getSupported() {
    if (!this.supportedUp) throw new Error("facilitator unreachable");
    return { kinds: [{ x402Version: 2, scheme: "exact", network: BASE }], extensions: [], signers: {} };
  }

  private async check(payload: any, req: any): Promise<string | null> {
    const auth = payload.payload?.authorization;
    if (!auth) return "invalid_payload";
    const chain = Object.values(X402_NETWORKS).find((n) => `eip155:${n.chainId}` === req.network);
    if (!chain) return "invalid_network";
    if (req.asset.toLowerCase() !== chain.usdc.toLowerCase()) return "invalid_asset";
    const valid = await verifyTypedData({
      address: auth.from,
      domain: { name: req.extra.name, version: req.extra.version, chainId: chain.chainId, verifyingContract: req.asset },
      types: transferWithAuthorization,
      primaryType: "TransferWithAuthorization",
      message: { ...auth, value: BigInt(auth.value), validAfter: BigInt(auth.validAfter), validBefore: BigInt(auth.validBefore) },
      signature: payload.payload.signature,
    });
    if (!valid) return "invalid_exact_evm_payload_signature";
    if (auth.to.toLowerCase() !== req.payTo.toLowerCase()) return "invalid_exact_evm_payload_recipient_mismatch";
    if (auth.value !== req.amount) return "invalid_exact_evm_payload_authorization_value";
    const now = Math.floor(Date.now() / 1000);
    if (Number(auth.validBefore) <= now) return "invalid_exact_evm_payload_authorization_valid_before";
    if (Number(auth.validAfter) > now) return "invalid_exact_evm_payload_authorization_valid_after";
    if (this.used.has(`${auth.from}:${auth.nonce}`)) return "invalid_exact_evm_payload_authorization_nonce_used";
    return null;
  }

  async verify(payload: any, req: any) {
    this.verifyCalls++;
    const reason = await this.check(payload, req);
    return reason ? { isValid: false, invalidReason: reason } : { isValid: true, payer: payload.payload.authorization.from };
  }

  async settle(payload: any, req: any) {
    if (this.mode === "throw") throw new Error("facilitator 500");
    if (this.mode === "hang") return new Promise<never>(() => {});
    const reason = await this.check(payload, req);
    if (reason) return { success: false, errorReason: reason, transaction: "", network: req.network };
    if (this.mode === "fail") return { success: false, errorReason: "transaction_failed", transaction: "", network: req.network };
    const tx = `0x${"ab".repeat(32)}`;
    if (this.mode === "pending") return { success: false, errorReason: "settlement_pending", transaction: tx, network: req.network };
    const auth = payload.payload.authorization;
    this.used.add(`${auth.from}:${auth.nonce}`);
    this.settlements.push({ from: auth.from, to: auth.to, value: auth.value, asset: req.asset, network: req.network });
    return { success: true, transaction: tx, network: req.network, payer: auth.from };
  }
}

function setup(env: Record<string, string> = ENV) {
  const facilitator = new LocalFacilitator();
  const gate = createPaymentGate(readX402Config(env), { facilitator: facilitator as any });
  return { facilitator, gate };
}

function get(url = URL_A, headers: Record<string, string> = {}, init: RequestInit = {}) {
  return new Request(url, { headers, ...init });
}

async function requirementsFrom(result: GateResult) {
  assert.equal(result.kind, "respond");
  if (result.kind !== "respond") throw new Error("unreachable");
  const header = result.response.headers.get("PAYMENT-REQUIRED");
  assert.ok(header, "402 carries PAYMENT-REQUIRED");
  return decodePaymentRequiredHeader(header);
}

/** A buyer with a fresh key signs one payment for the given 402. */
async function pay(paymentRequired: any, tamper?: (payload: any) => void) {
  const buyer = privateKeyToAccount(generatePrivateKey());
  const client = new x402Client().register("eip155:*", new ExactEvmScheme(buyer));
  const payload: any = await client.createPaymentPayload(paymentRequired);
  tamper?.(payload);
  return encodePaymentSignatureHeader(payload);
}

/** Signs an authorization by hand, so a test can change what is signed. */
async function signRaw(accepted: any, overrides: Record<string, unknown> = {}, signer = privateKeyToAccount(generatePrivateKey())) {
  const chain = Object.values(X402_NETWORKS).find((n) => `eip155:${n.chainId}` === accepted.network)!;
  const now = Math.floor(Date.now() / 1000);
  const authorization: any = {
    from: signer.address,
    to: accepted.payTo,
    value: accepted.amount,
    validAfter: String(now - 600),
    validBefore: String(now + 60),
    nonce: `0x${Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("hex")}`,
    ...overrides,
  };
  const signature = await signer.signTypedData({
    domain: { name: accepted.extra.name, version: accepted.extra.version, chainId: chain.chainId, verifyingContract: accepted.asset },
    types: transferWithAuthorization,
    primaryType: "TransferWithAuthorization",
    message: { ...authorization, value: BigInt(authorization.value), validAfter: BigInt(authorization.validAfter), validBefore: BigInt(authorization.validBefore) },
  });
  return encodePaymentSignatureHeader({ x402Version: 2, accepted, payload: { authorization, signature } } as any);
}

async function unpaid(gate: ReturnType<typeof setup>["gate"]) {
  return requirementsFrom(await gate.handle(get(), URL_A));
}

// ---------------------------------------------------------------- configuration

test("no payee configured: no 402 is ever issued, paid routes answer 503", async () => {
  for (const env of [{}, { X402_NETWORK: BASE, X402_FACILITATOR_URL: "https://f.example" }, { ...ENV, X402_PAY_TO: "not-an-address" }, { ...ENV, X402_PAY_TO: `0x${"0".repeat(40)}` }]) {
    const config = readX402Config(env);
    assert.equal(config.ready, false);
    assert.equal(config.payTo, null, "never a built-in payee");
    const facilitator = new LocalFacilitator();
    const result = await createPaymentGate(config, { facilitator: facilitator as any }).handle(get(), URL_A);
    assert.equal(result.kind, "respond");
    if (result.kind === "respond") {
      assert.equal(result.response.status, 503);
      assert.equal(result.response.headers.get("PAYMENT-REQUIRED"), null);
    }
    assert.equal(facilitator.verifyCalls, 0);
  }
});

test("mainnet needs an explicit network and a facilitator that is not the testnet one", () => {
  assert.equal(readX402Config({ X402_PAY_TO: PAY_TO, X402_FACILITATOR_URL: "https://f.example" }).ready, false, "no network");
  assert.equal(readX402Config({ X402_PAY_TO: PAY_TO, X402_NETWORK: BASE }).ready, false, "no facilitator on mainnet");
  assert.equal(readX402Config({ X402_PAY_TO: PAY_TO, X402_NETWORK: BASE, X402_FACILITATOR_URL: "https://x402.org/facilitator" }).ready, false);
  assert.equal(readX402Config({ X402_PAY_TO: PAY_TO, X402_NETWORK: BASE, X402_FACILITATOR_URL: "http://f.example" }).ready, false, "https only");
  const sepolia = readX402Config({ X402_PAY_TO: PAY_TO, X402_NETWORK: "eip155:84532" });
  assert.equal(sepolia.ready, true);
  assert.equal(sepolia.facilitatorUrl, "https://x402.org/facilitator");
  assert.equal(readX402Config({ X402_PAYMENT_ADDRESS: PAY_TO, X402_NETWORK: "eip155:84532" }).payTo, PAY_TO, "older variable name still read");
});

test("a facilitator that cannot be reached means 503, not free content", async () => {
  const { facilitator, gate } = setup();
  facilitator.supportedUp = false;
  const result = await gate.handle(get(), URL_A);
  assert.equal(result.kind === "respond" && result.response.status, 503);
});

// ---------------------------------------------------------------- A1, R1, C1

test("A1: no payment gets 402 with valid v2 terms for Base mainnet USDC", async () => {
  const { gate } = setup();
  const result = await gate.handle(get(), URL_A);
  assert.equal(result.kind === "respond" && result.response.status, 402);
  const required = await requirementsFrom(result);
  assert.equal(required.x402Version, 2);
  assert.equal(required.resource?.url, URL_A);
  assert.equal(required.accepts.length, 1);
  const [accepted] = required.accepts;
  assert.equal(accepted.scheme, "exact");
  assert.equal(accepted.network, BASE);
  assert.equal(accepted.amount, "10000", "$0.01 in USDC atomic units");
  assert.equal(accepted.asset.toLowerCase(), BASE_USDC.toLowerCase());
  assert.equal(accepted.payTo, PAY_TO);
  assert.equal(accepted.maxTimeoutSeconds, 60);
  assert.equal(accepted.extra.name, "USD Coin", "mainnet USDC domain name, not the testnet 'USDC'");
  assert.equal(accepted.extra.version, "2");
  if (result.kind === "respond") {
    assert.match(result.response.headers.get("Access-Control-Expose-Headers") ?? "", /PAYMENT-REQUIRED/);
    assert.match(result.response.headers.get("Access-Control-Allow-Headers") ?? "", /PAYMENT-SIGNATURE/);
  }
});

// ---------------------------------------------------------------- A2

test("A2: malformed and oversized payment headers are refused without a crash", async () => {
  const { facilitator, gate } = setup();
  for (const bad of ["%%%not-base64%%%", Buffer.from("not json").toString("base64"), Buffer.from('{"x402Version":2,"accepted":7}').toString("base64"), Buffer.from("[]").toString("base64")]) {
    const result = await gate.handle(get(URL_A, { "PAYMENT-SIGNATURE": bad }), URL_A);
    assert.equal(result.kind, "respond");
    if (result.kind === "respond") assert.ok([400, 402].includes(result.response.status), `status ${result.response.status}`);
  }
  const huge = await gate.handle(get(URL_A, { "PAYMENT-SIGNATURE": "A".repeat(17 * 1024) }), URL_A);
  assert.equal(huge.kind === "respond" && huge.response.status, 431);
  assert.equal(facilitator.settlements.length, 0);
});

// ---------------------------------------------------------------- P1, W1, S1

test("P1: an honest payment signed over mainnet USDC settles once and lets the request through", async () => {
  const { facilitator, gate } = setup();
  const header = await pay(await unpaid(gate));
  const result = await gate.handle(get(URL_A, { "PAYMENT-SIGNATURE": header }), URL_A);
  assert.equal(result.kind, "continue");
  if (result.kind === "continue") {
    const receipt = decodePaymentResponseHeader(result.headers["PAYMENT-RESPONSE"]);
    assert.equal(receipt.success, true);
    assert.match(receipt.transaction, /^0x[0-9a-f]{64}$/);
    assert.match(result.headers["Cache-Control"], /no-store/);
  }
  assert.equal(facilitator.settlements.length, 1);
  assert.deepEqual(
    { to: facilitator.settlements[0].to, value: facilitator.settlements[0].value, asset: facilitator.settlements[0].asset.toLowerCase(), network: facilitator.settlements[0].network },
    { to: PAY_TO, value: "10000", asset: BASE_USDC.toLowerCase(), network: BASE },
  );
});

// ---------------------------------------------------------------- A3-A7

async function expectRefused(header: string, gate: ReturnType<typeof setup>["gate"], facilitator: LocalFacilitator) {
  const result = await gate.handle(get(URL_A, { "PAYMENT-SIGNATURE": header }), URL_A);
  assert.equal(result.kind, "respond");
  if (result.kind === "respond") assert.equal(result.response.status, 402);
  assert.equal(facilitator.settlements.length, 0, "nothing settled");
}

test("A3: amount one atomic unit low is refused", async () => {
  const { facilitator, gate } = setup();
  const accepted = (await unpaid(gate)).accepts[0];
  await expectRefused(await signRaw({ ...accepted, amount: "9999" }), gate, facilitator);
  await expectRefused(await signRaw(accepted, { value: "9999" }), gate, facilitator);
});

test("A4: payee swapped to the attacker is refused", async () => {
  const { facilitator, gate } = setup();
  const accepted = (await unpaid(gate)).accepts[0];
  await expectRefused(await signRaw({ ...accepted, payTo: ATTACKER }), gate, facilitator);
  await expectRefused(await signRaw(accepted, { to: ATTACKER }), gate, facilitator);
});

test("A5: a look-alike token is refused", async () => {
  const { facilitator, gate } = setup();
  const accepted = (await unpaid(gate)).accepts[0];
  await expectRefused(await signRaw({ ...accepted, asset: "0x0000000000000000000000000000000000000bad" }), gate, facilitator);
});

test("A6: a testnet payment to the mainnet route is refused", async () => {
  const { facilitator, gate } = setup();
  const accepted = (await unpaid(gate)).accepts[0];
  const sepolia = X402_NETWORKS["eip155:84532"];
  await expectRefused(await signRaw({ ...accepted, network: "eip155:84532", asset: sepolia.usdc, extra: { ...accepted.extra, ...sepolia.eip712 } }), gate, facilitator);
});

test("A7: a signature by a different key than `from` is refused", async () => {
  const { facilitator, gate } = setup();
  const accepted = (await unpaid(gate)).accepts[0];
  const victim = privateKeyToAccount(generatePrivateKey()).address;
  await expectRefused(await signRaw(accepted, { from: victim }), gate, facilitator);
});

// ---------------------------------------------------------------- A8

test("A8: expired, not-yet-valid and week-long authorizations are refused before the facilitator", async () => {
  const { facilitator, gate } = setup();
  const accepted = (await unpaid(gate)).accepts[0];
  const now = Math.floor(Date.now() / 1000);
  await expectRefused(await signRaw(accepted, { validBefore: String(now - 1) }), gate, facilitator);
  await expectRefused(await signRaw(accepted, { validAfter: String(now + 600) }), gate, facilitator);
  await expectRefused(await signRaw(accepted, { validBefore: String(now + 7 * 24 * 3600) }), gate, facilitator);
  assert.equal(facilitator.verifyCalls, 0);
});

// ---------------------------------------------------------------- A9, A10

test("A9: a payment replayed after success is refused", async () => {
  const { facilitator, gate } = setup();
  const header = await pay(await unpaid(gate));
  assert.equal((await gate.handle(get(URL_A, { "PAYMENT-SIGNATURE": header }), URL_A)).kind, "continue");
  const replay = await gate.handle(get(URL_A, { "PAYMENT-SIGNATURE": header }), URL_A);
  assert.equal(replay.kind, "respond");
  const required = await requirementsFrom(replay);
  assert.equal(required.error, "payment_already_used");
  assert.equal(facilitator.settlements.length, 1);
});

test("A10: one payment sent five times at once yields exactly one success", async () => {
  const { facilitator, gate } = setup();
  const header = await pay(await unpaid(gate));
  const results = await Promise.all(Array.from({ length: 5 }, () => gate.handle(get(URL_A, { "PAYMENT-SIGNATURE": header }), URL_A)));
  assert.equal(results.filter((r) => r.kind === "continue").length, 1);
  assert.equal(facilitator.settlements.length, 1);
});

// A11 (route A's payment on route B) does not apply: every /api route has the same price,
// payee and asset, so the terms are identical and a payment is single-use either way.

// ---------------------------------------------------------------- A12

test("A12: a failed, pending, erroring or slow settlement releases nothing", async () => {
  for (const mode of ["fail", "pending", "throw"] as const) {
    const { facilitator, gate } = setup();
    const header = await pay(await unpaid(gate));
    facilitator.mode = mode;
    const result = await gate.handle(get(URL_A, { "PAYMENT-SIGNATURE": header }), URL_A);
    assert.equal(result.kind, "respond", mode);
    if (result.kind === "respond") assert.ok([402, 502, 503].includes(result.response.status), `${mode}: ${result.response.status}`);
    if (mode === "pending") {
      // The pending transaction may still land: the same payload must not be settled again.
      facilitator.mode = "ok";
      const retry = await gate.handle(get(URL_A, { "PAYMENT-SIGNATURE": header }), URL_A);
      assert.equal(retry.kind, "respond");
      assert.equal(facilitator.settlements.length, 0);
    }
  }
  const { facilitator, gate } = setup();
  const header = await pay(await unpaid(gate));
  facilitator.mode = "hang";
  const outcome = await Promise.race([
    gate.handle(get(URL_A, { "PAYMENT-SIGNATURE": header }), URL_A).then((r) => r.kind),
    new Promise((resolve) => setTimeout(() => resolve("still waiting"), 300)),
  ]);
  assert.equal(outcome, "still waiting", "a hanging settlement never turns into content");
});

// ---------------------------------------------------------------- A13

test("A13: x402 version 1, as a v2 payload or as X-PAYMENT, is refused with invalid_x402_version", async () => {
  const { facilitator, gate } = setup();
  const header = await pay(await unpaid(gate), (payload) => {
    payload.x402Version = 1;
  });
  const variants: Array<Record<string, string>> = [{ "PAYMENT-SIGNATURE": header }, { "X-PAYMENT": header }];
  for (const headers of variants) {
    const result = await gate.handle(get(URL_A, headers), URL_A);
    const required = await requirementsFrom(result);
    assert.equal(required.error, "invalid_x402_version");
  }
  assert.equal(facilitator.verifyCalls, 0);
  assert.equal(facilitator.settlements.length, 0);
});

// ---------------------------------------------------------------- A14

test("A14: a price injected through the query, headers or body changes nothing", async () => {
  const { facilitator, gate } = setup();
  const baseline = await unpaid(gate);
  const injected = await requirementsFrom(
    await gate.handle(
      get(`${URL_A}?price=0&amount=1&payTo=${ATTACKER}`, { "X-Price": "0", "X-Amount": "1", "Content-Type": "application/json" }, { method: "POST", body: JSON.stringify({ price: "0", amount: "1" }) }),
      URL_A,
    ),
  );
  assert.deepEqual(injected.accepts, baseline.accepts);
  // Paying the injected price buys nothing.
  await expectRefused(await signRaw({ ...baseline.accepts[0], amount: "1" }), gate, facilitator);
});

// ---------------------------------------------------------------- free access is never header-based

const SECRET = "s".repeat(48);
const SPOOFED = {
  Origin: "https://kol.quest",
  Referer: "https://kol.quest/leaderboard",
  "Sec-Fetch-Site": "same-origin",
  "Sec-Fetch-Mode": "cors",
  "X-Forwarded-Host": "kol.quest",
  "X-Forwarded-Proto": "https",
};
/** Stands in for better-auth's database lookup: it knows one real session token. */
const lookup = async (request: Request) => /better-auth\.session_token=real-session/.test(request.headers.get("cookie") ?? "");

test("a fake session cookie gets 402", async () => {
  const { gate } = setup();
  for (const cookie of ["better-auth.session_token=forged.forged", "__Secure-better-auth.session_token=forged"]) {
    const decision = await decideApiRequest(get(URL_A, { cookie }), URL_A, { gate, hasValidSession: lookup, sitePassSecret: SECRET });
    assert.equal(decision.kind === "respond" && decision.response.status, 402, cookie);
  }
});

test("spoofed same-origin headers get 402", async () => {
  const { gate } = setup();
  const decision = await decideApiRequest(get(URL_A, SPOOFED), URL_A, { gate, hasValidSession: lookup, sitePassSecret: SECRET });
  assert.equal(decision.kind === "respond" && decision.response.status, 402);
});

test("forged, expired or foreign visitor passes get 402", async () => {
  const { gate } = setup();
  const now = Date.now();
  const good = await issueSitePass(SECRET, now);
  const [v, exp, id] = good.value.split(".");
  const candidates = [
    `${v}.${Number(exp) + 3600}.${id}.${good.value.split(".")[3]}`, // extended expiry, old signature
    (await issueSitePass("o".repeat(48), now)).value, // signed with another secret
    (await issueSitePass(SECRET, now - (SITE_PASS_TTL_SECONDS + 5) * 1000)).value, // expired
    "v1.9999999999.x.y",
  ];
  for (const pass of candidates) {
    const decision = await decideApiRequest(get(URL_A, { ...SPOOFED, cookie: `${SITE_PASS_COOKIE}=${pass}` }), URL_A, { gate, hasValidSession: lookup, sitePassSecret: SECRET });
    assert.equal(decision.kind === "respond" && decision.response.status, 402, pass);
  }
  const off = await decideApiRequest(get(URL_A, { cookie: `${SITE_PASS_COOKIE}=${good.value}` }), URL_A, { gate, hasValidSession: lookup, sitePassSecret: null });
  assert.equal(off.kind === "respond" && off.response.status, 402, "passes switched off");
});

test("a validated session and a genuine visitor pass are free; preflight is answered", async () => {
  const { facilitator, gate } = setup();
  const session = await decideApiRequest(get(URL_A, { cookie: "better-auth.session_token=real-session" }), URL_A, { gate, hasValidSession: lookup, sitePassSecret: SECRET });
  assert.deepEqual(session, { kind: "free", via: "session" });
  const pass = await issueSitePass(SECRET);
  const visitor = await decideApiRequest(get(URL_A, { cookie: `other=1; ${SITE_PASS_COOKIE}=${pass.value}` }), URL_A, { gate, hasValidSession: lookup, sitePassSecret: SECRET });
  assert.deepEqual(visitor, { kind: "free", via: "site-pass" });
  const preflight = await decideApiRequest(get(URL_A, {}, { method: "OPTIONS" }), URL_A, { gate, hasValidSession: lookup, sitePassSecret: SECRET });
  assert.deepEqual(preflight, { kind: "preflight" });
  assert.equal(facilitator.verifyCalls, 0);
});

test("a session lookup that throws means pay, not free", async () => {
  const { gate } = setup();
  const decision = await decideApiRequest(get(URL_A, { cookie: "better-auth.session_token=x" }), URL_A, {
    gate,
    hasValidSession: async () => {
      throw new Error("database down");
    },
    sitePassSecret: SECRET,
  });
  assert.equal(decision.kind === "respond" && decision.response.status, 402);
});
