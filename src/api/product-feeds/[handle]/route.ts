import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { MedusaError } from "@medusajs/framework/utils";
import { PRODUCT_FEED_MODULE } from "../../../modules/product-feed";
import type ProductFeedModuleService from "../../../modules/product-feed/service";
import { generateProductFeedWorkflow } from "../../../workflows/generate-product-feed";

// GET /product-feeds/:handle(.xml|.csv): the feed's last generated file, for
// Google Merchant Center and Meta Commerce Manager to fetch on a schedule.
// Public, outside /store, because those crawlers can't send a publishable key.
export const GET = async (req: MedusaRequest, res: MedusaResponse) => {
  const service =
    req.scope.resolve<ProductFeedModuleService>(PRODUCT_FEED_MODULE);

  const [, handle, extension] =
    /^(.+?)(?:\.(xml|csv))?$/.exec(req.params.handle) ?? [];

  const definition = await service.getFeedDefinition(handle);
  if (extension && extension !== (definition.format ?? "xml")) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      `Product feed "${handle}" is not served as ${extension}`,
    );
  }

  let [feed] = await service.listProductFeeds({ handle });
  // The first request after setting a feed up builds it; then the job keeps it fresh.
  if (!feed?.content) {
    await generateProductFeedWorkflow(req.scope).run({ input: { handle } });
    [feed] = await service.listProductFeeds({ handle });
  }

  res.setHeader("Content-Type", feed.content_type ?? "application/xml");
  res.setHeader(
    "Cache-Control",
    `public, max-age=${(await service.getRefreshInterval()) * 60}`,
  );
  if (feed.generated_at) {
    res.setHeader("Last-Modified", new Date(feed.generated_at).toUTCString());
  }

  res.status(200).send(feed.content);
};
