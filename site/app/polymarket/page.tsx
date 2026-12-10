import { getPolymarketTraders, getPolymarketMarkets } from "@/lib/data";
import PolymarketLeaderboard from "./PolymarketLeaderboard";
import { pageMetadata } from "@/lib/seo";

export const revalidate = 3600;

export const metadata = pageMetadata({
  title: "Polymarket Leaderboard",
  description:
    "Top Polymarket prediction market traders by PnL, volume, and win rate.",
  path: "/polymarket",
});

export default async function PolymarketPage() {
  const [traders, markets] = await Promise.all([
    getPolymarketTraders(),
    getPolymarketMarkets(),
  ]);

  return (
    <PolymarketLeaderboard
      traders={traders}
      markets={markets}
    />
  );
}
