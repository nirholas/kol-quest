import LeaderboardClient from "../leaderboard/LeaderboardClient";
import { getData } from "@/lib/data";
import { pageMetadata } from "@/lib/seo";

export const revalidate = 3600;

export const metadata = pageMetadata({
  title: "Most Profitable: Highest Profit KOLs",
  description:
    "Solana KOLs ranked by total profit in SOL. Find the biggest earners.",
  path: "/most-profitable",
});

export default async function MostProfitablePage() {
  const data = await getData();
  return (
    <LeaderboardClient
      data={data}
      defaultSort="profit"
      defaultDir="desc"
      title="Most Profitable"
      subtitle="Ranked by profit in SOL — the biggest earners"
    />
  );
}
