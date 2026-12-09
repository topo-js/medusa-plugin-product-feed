import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { PRODUCT_FEED_MODULE } from "../../../../../modules/product-feed";
import type ProductFeedModuleService from "../../../../../modules/product-feed/service";
import { generateProductFeedWorkflow } from "../../../../../workflows/generate-product-feed";
import { listAdminProductFeeds } from "../../helpers";
import type { PostAdminGenerateProductFeedSchemaType } from "../../validators";

// POST /admin/product-feeds/:handle/generate: regenerates a feed now.
export const POST = async (
  req: AuthenticatedMedusaRequest<PostAdminGenerateProductFeedSchemaType>,
  res: MedusaResponse,
) => {
  const service =
    req.scope.resolve<ProductFeedModuleService>(PRODUCT_FEED_MODULE);

  const { handle } = req.params;
  await service.getFeedDefinition(handle);

  try {
    await generateProductFeedWorkflow(req.scope).run({
      input: { handle, additional_data: req.validatedBody?.additional_data },
    });
  } catch (error) {
    await service.recordError(handle, error);
    throw error;
  }

  const product_feed = (await listAdminProductFeeds(service)).find(
    (feed) => feed.handle === handle,
  );

  res.json({ product_feed });
};
