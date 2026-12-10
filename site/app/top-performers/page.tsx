import LeaderboardClient from "../leaderboard/LeaderboardClient";
import { getDataWithAvatars } from "@/lib/data";
import { pageMetadata } from "@/lib/seo";

export const revalidate = 3600;

export const metadata = pageMetadata({
  title: "Top Performers: Highest Win Rate KOLs",
  description:
    "Solana KOLs ranked by win rate. Find the most consistent traders.",
  path: "/top-performers",
});

export default async function TopPerformersPage() {
  const data = await getDataWithAvatars();
  return (
    <LeaderboardClient
      data={data}
      defaultSort="winrate"
      defaultDir="desc"
      title="Top Performers"
      subtitle="Ranked by win rate — the most consistent traders"
    />
  );
}
