import { createStep, StepResponse } from "@medusajs/framework/workflows-sdk";
import { PRODUCT_FEED_MODULE } from "../../modules/product-feed";
import type ProductFeedModuleService from "../../modules/product-feed/service";
import type { ProductFeedItem } from "../../modules/product-feed/types";
import { serializeFeed } from "../../utils/serialize-feed";
import type { ResolvedProductFeed } from "../types";

export const saveProductFeedStepId = "save-product-feed";

export type SaveProductFeedStepInput = {
  feed: ResolvedProductFeed;
  items: ProductFeedItem[];
};

type Previous = {
  id: string;
  created: boolean;
  content: string | null;
  content_type: string | null;
  item_count: number;
  generated_at: Date | null;
  error: string | null;
};

// Serializes the items and stores the file, replacing the feed's last one.
// Resolves with the stored feed, without its content.
export const saveProductFeedStep = createStep(
  saveProductFeedStepId,
  async ({ feed, items }: SaveProductFeedStepInput, { container }) => {
    const service =
      container.resolve<ProductFeedModuleService>(PRODUCT_FEED_MODULE);

    const { content, contentType } = serializeFeed(items, {
      format: feed.format,
      currencyCode: feed.currency_code,
      title: feed.title,
      description: feed.description,
      link: feed.link,
      selfUrl: feed.self_url,
      language: feed.locale,
    });

    const data = {
      content,
      content_type: contentType,
      item_count: items.length,
      generated_at: new Date(),
      error: null,
    };

    const [existing] = await service.listProductFeeds({ handle: feed.handle });
    const saved = existing
      ? await service.updateProductFeeds({ id: existing.id, ...data })
      : await service.createProductFeeds({ handle: feed.handle, ...data });

    const previous: Previous = existing
      ? {
          id: existing.id,
          created: false,
          content: existing.content,
          content_type: existing.content_type,
          item_count: existing.item_count,
          generated_at: existing.generated_at,
          error: existing.error,
        }
      : {
          id: saved.id,
          created: true,
          content: null,
          content_type: null,
          item_count: 0,
          generated_at: null,
          error: null,
        };

    return new StepResponse(
      {
        id: saved.id,
        handle: saved.handle,
        content_type: saved.content_type,
        item_count: saved.item_count,
        generated_at: saved.generated_at,
      },
      previous,
    );
  },
  async (previous, { container }) => {
    if (!previous) {
      return;
    }

    const service =
      container.resolve<ProductFeedModuleService>(PRODUCT_FEED_MODULE);

    if (previous.created) {
      await service.deleteProductFeeds(previous.id);

      return;
    }

    const { created: _created, ...restore } = previous;
    await service.updateProductFeeds(restore);
  },
);
