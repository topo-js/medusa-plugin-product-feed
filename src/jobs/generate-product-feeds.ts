import type { MedusaContainer } from "@medusajs/framework/types";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { PRODUCT_FEED_MODULE } from "../modules/product-feed";
import type ProductFeedModuleService from "../modules/product-feed/service";
import { generateProductFeedWorkflow } from "../workflows/generate-product-feed";

// Regenerates every feed older than the refreshInterval option, one at a time.
// A failed feed keeps serving its last file; the error shows in the admin.
export default async function generateProductFeedsJob(
  container: MedusaContainer,
) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER);
  const service =
    container.resolve<ProductFeedModuleService>(PRODUCT_FEED_MODULE);

  const definitions = await service.getFeedDefinitions();
  if (!definitions.length) {
    return;
  }

  const stored = await service.listProductFeeds({
    handle: definitions.map((feed) => feed.handle),
  });

  const due = Date.now() - (await service.getRefreshInterval()) * 60 * 1000;

  for (const { handle } of definitions) {
    const feed = stored.find((f) => f.handle === handle);
    if (feed?.generated_at && new Date(feed.generated_at).getTime() > due) {
      continue;
    }

    try {
      await generateProductFeedWorkflow(container).run({ input: { handle } });
    } catch (error) {
      logger.error(`Product feed "${handle}" failed: ${String(error)}`);
      await service.recordError(handle, error);
    }
  }
}

export const config = {
  name: "generate-product-feeds",
  schedule: "*/15 * * * *",
};
