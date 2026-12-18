#!/usr/bin/env node
/**
 * Pays for one KolQuest API request over x402 v2 and prints what came back: the terms,
 * the settlement transaction and the start of the response. For the first real payment
 * test in MAINNET.md.
 *
 *   BUYER_PRIVATE_KEY=0x... node scripts/x402-pay-once.mjs https://kol.quest/api/leaderboard
 *
 * It refuses to sign more than MAX_AMOUNT atomic units (default 10000 = $0.01 USDC) or on
 * a network other than EXPECT_NETWORK (default eip155:8453, Base mainnet). The buyer needs
 * USDC only; EIP-3009 payments need no ETH. Exit code 0 only when the payment settled and
 * the response was 2xx.
 */
import { x402Client, x402HTTPClient } from "@x402/core/client";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { privateKeyToAccount } from "viem/accounts";

const url = process.argv[2];
const key = process.env.BUYER_PRIVATE_KEY ?? "";
const maxAmount = BigInt(process.env.MAX_AMOUNT ?? "10000");
const expectNetwork = process.env.EXPECT_NETWORK ?? "eip155:8453";

if (!url || !/^0x[0-9a-fA-F]{64}$/.test(key)) {
  console.error("usage: BUYER_PRIVATE_KEY=0x<64 hex> node scripts/x402-pay-once.mjs <url>");
  process.exit(2);
}

const account = privateKeyToAccount(key);
const http = new x402HTTPClient(new x402Client().register(expectNetwork, new ExactEvmScheme(account)));
const accept = { accept: "application/json" };

const first = await fetch(url, { headers: accept });
if (first.status !== 402) {
  console.error(`expected 402, got ${first.status}: ${(await first.text()).slice(0, 300)}`);
  process.exit(1);
}
const body = await first.json().catch(() => undefined);
const required = http.getPaymentRequiredResponse((name) => first.headers.get(name), body);
console.log("terms:", JSON.stringify(required.accepts, null, 2));

const payload = await http.createPaymentPayload(required);
const { network, amount, payTo, asset } = payload.accepted;
if (network !== expectNetwork) throw new Error(`refusing: network ${network} is not ${expectNetwork}`);
if (BigInt(amount) > maxAmount) throw new Error(`refusing: amount ${amount} is above MAX_AMOUNT ${maxAmount}`);
console.log(`paying ${amount} atomic units of ${asset} on ${network} to ${payTo} from ${account.address}`);

const paid = await fetch(url, { headers: { ...accept, ...http.encodePaymentSignatureHeader(payload) } });
const receipt = paid.headers.get("PAYMENT-RESPONSE") ? http.getPaymentSettleResponse((name) => paid.headers.get(name)) : null;
console.log(`status: ${paid.status}`);
console.log("settlement:", JSON.stringify(receipt));
console.log("body:", (await paid.text()).slice(0, 500));
process.exit(paid.ok && receipt?.success ? 0 : 1);
