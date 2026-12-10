import FeedClient from "./FeedClient";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Live Trade Feed",
  description:
    "Real-time buys and sells from the smartest tracked wallets on Solana & BSC.",
  path: "/feed",
});

export default function FeedPage() {
  return (
    <div className="max-w-7xl mx-auto px-6 py-10">
      <FeedClient />
    </div>
  );
}
