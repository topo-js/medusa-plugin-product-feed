import type {
  ProductFeedAttributeOptions,
  ProductFeedChannel,
  ProductFeedItem,
  ProductFeedItemsPer,
  ProductFeedShipping,
} from "../modules/product-feed/types";
import { firstValue, toPaths } from "./field-path";
import { fillPath, joinUrl, plainText } from "./text";

export const DEFAULT_PRODUCT_PATH = "/{country_code}/products/{handle}";
export const DEFAULT_VARIANT_QUERY_PARAM = "v_id";
export const DEFAULT_EXCLUDE_METADATA_KEY = "exclude_from_feeds";

const MAX_TITLE = 150;
const MAX_DESCRIPTION = 5000;
const MAX_ADDITIONAL_IMAGES = 10;

export type FeedCalculatedPrice = {
  calculated_amount?: number | null;
  original_amount?: number | null;
  // Set when the plugin computed taxes (regions with automatic taxes).
  calculated_amount_with_tax?: number | null;
  original_amount_with_tax?: number | null;
  currency_code?: string | null;
};

export type FeedSourceVariant = {
  id: string;
  title?: string | null;
  sku?: string | null;
  ean?: string | null;
  upc?: string | null;
  barcode?: string | null;
  thumbnail?: string | null;
  manage_inventory?: boolean | null;
  allow_backorder?: boolean | null;
  // Stock in the feed's sales channel; set by the plugin before building.
  inventory_quantity?: number | null;
  options?:
    | { value?: string | null; option?: { title?: string | null } | null }[]
    | null;
  images?: { url?: string | null; rank?: number | null }[] | null;
  calculated_price?: FeedCalculatedPrice | null;
  metadata?: Record<string, unknown> | null;
  [field: string]: unknown;
};

export type FeedSourceProduct = {
  id: string;
  handle?: string | null;
  title?: string | null;
  subtitle?: string | null;
  description?: string | null;
  thumbnail?: string | null;
  images?: { url?: string | null; rank?: number | null }[] | null;
  categories?: { id: string }[] | null;
  variants?: FeedSourceVariant[] | null;
  metadata?: Record<string, unknown> | null;
  [field: string]: unknown;
};

export type FeedCategory = {
  id: string;
  name?: string | null;
  handle?: string | null;
  parent_category_id?: string | null;
};

export type BuildFeedItemsContext = {
  channel: ProductFeedChannel;
  itemsPer: ProductFeedItemsPer;
  currencyCode: string;
  storefrontUrl: string;
  productPath?: string;
  variantQueryParam?: string | false;
  countryCode?: string;
  locale?: string;
  attributes?: ProductFeedAttributeOptions;
  categories?: FeedCategory[];
  categoryMap?: Record<string, string | number>;
  shipping?: ProductFeedShipping[];
  excludeMetadataKey?: string;
};

type Availability = "in_stock" | "backorder" | "out_of_stock";

const AVAILABILITY: Record<ProductFeedChannel, Record<Availability, string>> = {
  google: {
    in_stock: "in_stock",
    backorder: "backorder",
    out_of_stock: "out_of_stock",
  },
  meta: {
    in_stock: "in stock",
    backorder: "available for order",
    out_of_stock: "out of stock",
  },
};

const variantAvailability = (variant: FeedSourceVariant): Availability => {
  if (!variant.manage_inventory || (variant.inventory_quantity ?? 0) > 0) {
    return "in_stock";
  }

  return variant.allow_backorder ? "backorder" : "out_of_stock";
};

const bestAvailability = (variants: FeedSourceVariant[]): Availability => {
  const all = variants.map(variantAvailability);

  return all.includes("in_stock")
    ? "in_stock"
    : all.includes("backorder")
      ? "backorder"
      : "out_of_stock";
};

// What the customer pays, tax included when the plugin could compute it.
const amounts = (variant: FeedSourceVariant) => {
  const price = variant.calculated_price;
  const current = price?.calculated_amount_with_tax ?? price?.calculated_amount;
  if (typeof current !== "number") {
    return null;
  }

  const original =
    price?.original_amount_with_tax ?? price?.original_amount ?? current;

  return { current, original: Math.max(original, current) };
};

export const formatPrice = (amount: number, currencyCode: string): string =>
  `${amount.toFixed(2)} ${currencyCode.toUpperCase()}`;

const isExcluded = (product: FeedSourceProduct, key: string) => {
  const value = product.metadata?.[key];

  return value === true || value === "true";
};

const sortedImages = (images?: FeedSourceProduct["images"]) =>
  [...(images ?? [])]
    .sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))
    .map((image) => image.url)
    .filter((url): url is string => !!url);

const optionValue = (variant: FeedSourceVariant, pattern: RegExp) =>
  variant.options?.find((o) => pattern.test(o.option?.title ?? ""))?.value ??
  undefined;

// Category id -> { path "Hair > Shampoo", depth }.
export const categoryPaths = (categories: FeedCategory[] = []) => {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const paths = new Map<string, { path: string; depth: number }>();
  const resolve = (category: FeedCategory, seen: Set<string>) => {
    const known = paths.get(category.id);
    if (known) {
      return known;
    }

    const parent =
      category.parent_category_id && !seen.has(category.parent_category_id)
        ? byId.get(category.parent_category_id)
        : undefined;

    const above = parent
      ? resolve(parent, seen.add(category.id))
      : { path: "", depth: 0 };

    const name = category.name ?? category.handle ?? category.id;
    const result = {
      path: above.path ? `${above.path} > ${name}` : name,
      depth: above.depth + 1,
    };

    paths.set(category.id, result);

    return result;
  };

  categories.forEach((category) => resolve(category, new Set()));

  return paths;
};

// The deepest category with a Google mapping, and the deepest category's path
// for product_type.
const productCategories = (
  product: FeedSourceProduct,
  context: BuildFeedItemsContext,
  paths: Map<string, { path: string; depth: number }>,
) => {
  const byId = new Map((context.categories ?? []).map((c) => [c.id, c]));
  let deepest: { path: string; depth: number } | undefined;
  let mapped: { value: string; depth: number } | undefined;

  for (const { id } of product.categories ?? []) {
    const path = paths.get(id);
    if (!path) {
      continue;
    }

    if (!deepest || path.depth > deepest.depth) {
      deepest = path;
    }

    const handle = byId.get(id)?.handle;
    const value =
      (handle !== undefined && handle !== null
        ? context.categoryMap?.[handle]
        : undefined) ?? context.categoryMap?.[id];

    if (value !== undefined && (!mapped || path.depth > mapped.depth)) {
      mapped = { value: String(value), depth: path.depth };
    }
  }

  return { productType: deepest?.path, googleCategory: mapped?.value };
};

const shippingFor = (
  context: BuildFeedItemsContext,
  price: number,
): ProductFeedShipping[] | undefined => {
  if (context.channel !== "google" || !context.shipping?.length) {
    return undefined;
  }

  return context.shipping.map((rate) => ({
    country: rate.country.toUpperCase(),
    service: rate.service,
    price:
      rate.free_above !== undefined && price >= rate.free_above
        ? 0
        : rate.price,
  }));
};

const buildItem = (
  product: FeedSourceProduct,
  variant: FeedSourceVariant,
  group: FeedSourceVariant[],
  context: BuildFeedItemsContext,
  paths: Map<string, { path: string; depth: number }>,
): ProductFeedItem | null => {
  const price = amounts(variant);
  if (!price || !product.handle) {
    return null;
  }

  const perVariant = context.itemsPer === "variant";
  const grouped = perVariant && (product.variants?.length ?? 0) > 1;
  const roots = { product, variant };
  const attributes = context.attributes ?? {};

  const id =
    firstValue(
      roots,
      toPaths(attributes.id).length
        ? toPaths(attributes.id)
        : perVariant
          ? ["variant.sku", "variant.id"]
          : ["product.id"],
    ) ?? variant.id;

  // A product item stands for several variants: only one GTIN can describe it.
  const gtin =
    perVariant || group.length === 1
      ? firstValue(
          roots,
          toPaths(
            attributes.gtin ?? [
              "variant.ean",
              "variant.upc",
              "variant.barcode",
            ],
          ),
        )
      : undefined;

  const mpn =
    perVariant || group.length === 1
      ? firstValue(roots, toPaths(attributes.mpn))
      : undefined;

  const brand = firstValue(
    roots,
    toPaths(attributes.brand ?? "product.metadata.brand"),
  );

  const categories = productCategories(product, context, paths);
  const googleCategory =
    firstValue(
      roots,
      toPaths(
        attributes.google_product_category ??
          "product.metadata.google_product_category",
      ),
    ) ?? categories.googleCategory;

  const title = [
    product.title ?? "",
    grouped && variant.title && variant.title !== "Default variant"
      ? variant.title
      : "",
  ]
    .filter(Boolean)
    .join(" - ");

  let link = joinUrl(
    context.storefrontUrl,
    fillPath(context.productPath ?? DEFAULT_PRODUCT_PATH, {
      handle: product.handle,
      id: product.id,
      country_code: context.countryCode?.toLowerCase(),
      locale: context.locale,
    }),
  );

  const param = context.variantQueryParam ?? DEFAULT_VARIANT_QUERY_PARAM;
  if (grouped && param) {
    link += `${link.includes("?") ? "&" : "?"}${encodeURIComponent(param)}=${encodeURIComponent(variant.id)}`;
  }

  const images = [
    ...(perVariant ? sortedImages(variant.images) : []),
    ...(perVariant && variant.thumbnail ? [variant.thumbnail] : []),
    ...(product.thumbnail ? [product.thumbnail] : []),
    ...sortedImages(product.images),
  ].filter((url, i, all) => all.indexOf(url) === i);

  const availability = perVariant
    ? variantAvailability(variant)
    : bestAvailability(group);

  const managed = group.every((v) => v.manage_inventory);
  const quantity = group.reduce(
    (sum, v) => sum + Math.max(v.inventory_quantity ?? 0, 0),
    0,
  );

  const item: ProductFeedItem = {
    id,
    item_group_id: grouped ? product.id : undefined,
    title: title.slice(0, MAX_TITLE),
    description: plainText(
      product.description || product.subtitle || product.title || "",
      MAX_DESCRIPTION,
    ),
    link,
    image_link: images[0],
    additional_image_link:
      images.length > 1
        ? images.slice(1, MAX_ADDITIONAL_IMAGES + 1)
        : undefined,
    availability: AVAILABILITY[context.channel][availability],
    price: formatPrice(price.original, context.currencyCode),
    sale_price:
      price.current < price.original
        ? formatPrice(price.current, context.currencyCode)
        : undefined,
    condition:
      firstValue(
        roots,
        toPaths(attributes.condition ?? "product.metadata.condition"),
      ) ?? "new",
    brand,
    gtin,
    mpn,
    identifier_exists:
      context.channel === "google" && !gtin && !mpn ? "no" : undefined,
    google_product_category: googleCategory,
    product_type: categories.productType,
    color: perVariant ? optionValue(variant, /colou?r/i) : undefined,
    size: perVariant ? optionValue(variant, /size|talla|tama/i) : undefined,
    quantity_to_sell_on_facebook:
      context.channel === "meta" && managed ? quantity : undefined,
    shipping: shippingFor(context, price.current),
  };

  // Drop empty attributes so serializers write only what is known.
  for (const key of Object.keys(item)) {
    if (item[key] === undefined || item[key] === "") {
      delete item[key];
    }
  }

  return item;
};

// Products as query.graph returns them (with calculated prices and stock) ->
// feed items. Products without a handle or a price, and those excluded by
// metadata, are left out.
export const buildFeedItems = (
  products: FeedSourceProduct[],
  context: BuildFeedItemsContext,
): ProductFeedItem[] => {
  const excludeKey = context.excludeMetadataKey ?? DEFAULT_EXCLUDE_METADATA_KEY;
  const paths = categoryPaths(context.categories);
  const items: ProductFeedItem[] = [];

  for (const product of products) {
    if (isExcluded(product, excludeKey)) {
      continue;
    }

    const variants = (product.variants ?? []).filter((v) => amounts(v));
    if (!variants.length) {
      continue;
    }

    if (context.itemsPer === "variant") {
      for (const variant of variants) {
        const item = buildItem(product, variant, [variant], context, paths);
        if (item) {
          items.push(item);
        }
      }

      continue;
    }

    // One item per product: its cheapest variant sets the price.
    const cheapest = variants.reduce((a, b) =>
      amounts(b)!.current < amounts(a)!.current ? b : a,
    );

    const item = buildItem(product, cheapest, variants, context, paths);
    if (item) {
      items.push(item);
    }
  }

  return items;
};
