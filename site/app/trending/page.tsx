import TrendingClient from "./TrendingClient";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Trending Tokens",
  description:
    "Trending tokens aggregated across DexScreener, GeckoTerminal, CoinGecko, Birdeye, GMGN, and Jupiter, with trending scores.",
  path: "/trending",
});

export default function TrendingPage() {
  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 animate-fade-in">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Trending Tokens</h1>
        <p className="text-zinc-500 text-sm mt-1">
          Aggregated from DexScreener, GeckoTerminal, CoinGecko, Birdeye, GMGN & Jupiter. Auto-refreshes every 60s.
        </p>
      </div>
      <TrendingClient />
    </main>
  );
}
