import type {
  ProductFeedChannel,
  ProductFeedFormat,
  ProductFeedItem,
} from "../modules/product-feed/types";

export type GenerateProductFeedWorkflowInput = {
  // A feed handle from the plugin options.
  handle: string;
  additional_data?: Record<string, unknown>;
};

// A feed definition with its region, currency and URLs resolved.
export type ResolvedProductFeed = {
  handle: string;
  channel: ProductFeedChannel;
  format: ProductFeedFormat;
  region_id: string;
  currency_code: string;
  country_code?: string;
  locale?: string;
  sales_channel_id?: string;
  title: string;
  description?: string;
  link: string;
  self_url: string;
};

export type BuildProductFeedItemsStepOutput = {
  feed: ResolvedProductFeed;
  items: ProductFeedItem[];
};
