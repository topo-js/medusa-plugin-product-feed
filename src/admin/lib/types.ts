export type AdminProductFeed = {
  handle: string;
  channel: "google" | "meta";
  format: "xml" | "csv";
  region_id: string | null;
  country_code: string | null;
  locale: string | null;
  url: string;
  item_count: number;
  generated_at: string | null;
  error: string | null;
};

export type AdminProductFeedListResponse = {
  product_feeds: AdminProductFeed[];
  count: number;
};

export type AdminProductFeedResponse = {
  product_feed: AdminProductFeed;
};
