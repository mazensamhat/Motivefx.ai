import { json } from "@/lib/api";
import { fetchWhaleAlertsWithMeta } from "@/lib/terminal/feeds";
import { getDataMode, resolveFeedDataMode } from "@/lib/terminal/market-truth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const feedMode = await resolveFeedDataMode(request);
  const feed = await fetchWhaleAlertsWithMeta(feedMode);
  return json({
    items: feed.items,
    meta: {
      dataMode: feedMode,
      status: feed.status,
      sourceType: feed.sourceType,
      provider: feed.provider,
      updatedAt: feed.updatedAt,
      error: feed.error,
      signalDataMode: getDataMode(),
    },
  });
}
