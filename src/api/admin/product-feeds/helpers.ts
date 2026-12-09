import type ProductFeedModuleService from "../../../modules/product-feed/service";
import { joinUrl } from "../../../utils/text";

export type AdminProductFeed = {
  handle: string;
  channel: string;
  format: string;
  region_id: string | null;
  country_code: string | null;
  locale: string | null;
  url: string;
  item_count: number;
  generated_at: Date | null;
  error: string | null;
};

// The feeds set up in the plugin options, with their last generation.
export const listAdminProductFeeds = async (
  service: ProductFeedModuleService,
): Promise<AdminProductFeed[]> => {
  const options = await service.getOptions();
  const definitions = await service.getFeedDefinitions();
  const stored = definitions.length
    ? await service.listProductFeeds(
        { handle: definitions.map((feed) => feed.handle) },
        {
          select: ["id", "handle", "item_count", "generated_at", "error"],
        },
      )
    : [];

  return definitions.map((definition) => {
    const feed = stored.find((f) => f.handle === definition.handle);
    const format = definition.format ?? "xml";

    return {
      handle: definition.handle,
      channel: definition.channel ?? "google",
      format,
      region_id: definition.region_id ?? null,
      country_code: definition.country_code ?? null,
      locale: definition.locale ?? null,
      url: joinUrl(
        options.backendUrl ?? "",
        `/product-feeds/${definition.handle}.${format}`,
      ),
      item_count: feed?.item_count ?? 0,
      generated_at: feed?.generated_at ?? null,
      error: feed?.error ?? null,
    };
  });
};
