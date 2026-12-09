import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { PRODUCT_FEED_MODULE } from "../../../modules/product-feed";
import type ProductFeedModuleService from "../../../modules/product-feed/service";
import { listAdminProductFeeds } from "./helpers";

// GET /admin/product-feeds: the feeds set up in the plugin options and the
// status of their last generation.
export const GET = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) => {
  const service =
    req.scope.resolve<ProductFeedModuleService>(PRODUCT_FEED_MODULE);

  const product_feeds = await listAdminProductFeeds(service);

  res.json({ product_feeds, count: product_feeds.length });
};
