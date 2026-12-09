// Where a feed is read: Google Merchant Center or Meta (Facebook/Instagram) Catalog.
// Both read the same RSS 2.0 + g: attributes; they differ in a few values
// (availability wording) and attributes (shipping, quantity_to_sell_on_facebook).
export type ProductFeedChannel = "google" | "meta";

export type ProductFeedFormat = "xml" | "csv";

// One item per variant (with item_group_id, what Google and Meta recommend) or
// one per product, priced from its cheapest variant.
export type ProductFeedItemsPer = "variant" | "product";

export type ProductFeedShipping = {
  // ISO 3166-1 alpha-2, e.g. "ES".
  country: string;
  service?: string;
  // In the feed's currency, tax included.
  price: number;
  // Free shipping from this price on (the item's price, tax included).
  free_above?: number;
};

// A dotted path into the product being exported, with `product` and `variant`
// as roots: "variant.ean", "product.metadata.gtin", "product.brand.name".
// Paths into a relation (`product.brand.name`) also add it to the query, so a
// linked module like @topo-js/medusa-plugin-brand needs no code.
export type ProductFeedFieldPath = string;

export type ProductFeedAttributeOptions = {
  // Default: the variant's sku, or its id when it has none.
  id?: ProductFeedFieldPath | ProductFeedFieldPath[];
  // Default: variant.ean, variant.upc, variant.barcode (the first one set).
  gtin?: ProductFeedFieldPath | ProductFeedFieldPath[];
  // No default: Medusa has no manufacturer part number field.
  mpn?: ProductFeedFieldPath | ProductFeedFieldPath[];
  // Default: product.metadata.brand. With the brand plugin: "product.brand.name".
  brand?: ProductFeedFieldPath | ProductFeedFieldPath[];
  // Default: product.metadata.google_product_category, then `categoryMap`.
  google_product_category?: ProductFeedFieldPath | ProductFeedFieldPath[];
  // Default: product.metadata.condition, else "new".
  condition?: ProductFeedFieldPath | ProductFeedFieldPath[];
};

export type ProductFeedDefinition = {
  // URL segment and unique key: /product-feeds/<handle>(.xml|.csv)
  handle: string;
  channel?: ProductFeedChannel;
  format?: ProductFeedFormat;
  // The region that prices the feed. Either `region_id`, or `country_code`
  // (the region that has that country). The country also sets the tax
  // address, the shipping country and {country_code} in product links.
  region_id?: string;
  country_code?: string;
  // Translated titles and descriptions (Medusa's Translation module), e.g. "es-ES".
  locale?: string;
  // Only products in this sales channel, and its stock. Default: the store's
  // default sales channel.
  sales_channel_id?: string;
  items_per?: ProductFeedItemsPer;
  // Extra query.graph filters for products, e.g. { collection_id: ["pcol_..."] }.
  filters?: Record<string, unknown>;
  // Overrides the plugin-level ones for this feed.
  title?: string;
  description?: string;
  product_path?: string;
  shipping?: ProductFeedShipping[];
};

export type ProductFeedModuleOptions = {
  // The storefront's base URL, e.g. https://shop.example.com
  storefrontUrl?: string;
  // Medusa's public URL, where /product-feeds/... is served. Used for the feed's
  // self link and the URLs the admin shows. Default: storefrontUrl
  backendUrl?: string;
  // Product page path; placeholders {handle}, {id}, {country_code}, {locale}.
  // Default: /{country_code}/products/{handle} (Medusa's Next.js starter)
  productPath?: string;
  // Query parameter that selects a variant on the product page, added to the
  // link of each variant item. Default: v_id (Next.js starter). false: none.
  variantQueryParam?: string | false;
  title?: string;
  description?: string;
  feeds?: ProductFeedDefinition[];
  // Product category handle (or id) -> Google product category (id or path).
  // A product takes its deepest mapped category.
  categoryMap?: Record<string, string | number>;
  attributes?: ProductFeedAttributeOptions;
  // Extra product fields for query.graph, for your own paths or the
  // productFeedItemsBuilt hook, e.g. ["type.value", "tags.value"].
  fields?: string[];
  // Products with this metadata key set to true are left out. Default: exclude_from_feeds
  excludeMetadataKey?: string;
  // Minutes before the scheduled job regenerates a feed. Default: 60
  refreshInterval?: number;
};

// One line of a feed, with Google's attribute names (Meta uses the same ones).
// Values are already formatted: prices as "12.50 EUR".
export type ProductFeedItem = {
  id: string;
  item_group_id?: string;
  title: string;
  description: string;
  link: string;
  image_link?: string;
  additional_image_link?: string[];
  availability: string;
  price: string;
  sale_price?: string;
  condition?: string;
  brand?: string;
  gtin?: string;
  mpn?: string;
  identifier_exists?: "no";
  google_product_category?: string;
  product_type?: string;
  color?: string;
  size?: string;
  quantity_to_sell_on_facebook?: number;
  shipping?: ProductFeedShipping[];
  // Any other attribute, added by the productFeedItemsBuilt hook.
  [attribute: string]: unknown;
};
