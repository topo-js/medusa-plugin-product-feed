import {
  createHook,
  createWorkflow,
  transform,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import type { ProductFeedItem } from "../modules/product-feed/types";
import { buildProductFeedItemsStep } from "./steps/build-product-feed-items";
import { saveProductFeedStep } from "./steps/save-product-feed";
import type { GenerateProductFeedWorkflowInput } from "./types";

export const generateProductFeedWorkflowId = "generate-product-feed";

// Builds a feed set up in the plugin options and stores its file, which
// GET /product-feeds/:handle serves.
//
// Hook productFeedItemsBuilt: receives { feed, items, additional_data } and may
// return a new items array (add, change or drop items and attributes).
export const generateProductFeedWorkflow = createWorkflow(
  generateProductFeedWorkflowId,
  (input: GenerateProductFeedWorkflowInput) => {
    const { feed, items } = buildProductFeedItemsStep(input);

    const productFeedItemsBuilt = createHook("productFeedItemsBuilt", {
      feed,
      items,
      additional_data: input.additional_data,
    });

    const finalItems = transform(
      { items, result: productFeedItemsBuilt.getResult() },
      ({ items, result }): ProductFeedItem[] =>
        Array.isArray(result) ? (result as ProductFeedItem[]) : items,
    );

    const productFeed = saveProductFeedStep({ feed, items: finalItems });

    return new WorkflowResponse(productFeed, {
      hooks: [productFeedItemsBuilt],
    });
  },
);
