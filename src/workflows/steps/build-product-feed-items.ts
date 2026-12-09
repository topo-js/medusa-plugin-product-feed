import type {
  ITaxModuleService,
  MedusaContainer,
  RemoteQueryFunction,
  TaxCalculationContext,
} from "@medusajs/framework/types";
import {
  calculateAmountsWithTax,
  ContainerRegistrationKeys,
  getVariantAvailability,
  MedusaError,
  Modules,
  QueryContext,
} from "@medusajs/framework/utils";
import { createStep, StepResponse } from "@medusajs/framework/workflows-sdk";
import { PRODUCT_FEED_MODULE } from "../../modules/product-feed";
import type ProductFeedModuleService from "../../modules/product-feed/service";
import type {
  ProductFeedDefinition,
  ProductFeedModuleOptions,
} from "../../modules/product-feed/types";
import {
  buildFeedItems,
  type FeedCategory,
  type FeedSourceProduct,
} from "../../utils/feed-items";
import { queryFieldsForPaths, toPaths } from "../../utils/field-path";
import { joinUrl } from "../../utils/text";
import type {
  BuildProductFeedItemsStepOutput,
  GenerateProductFeedWorkflowInput,
  ResolvedProductFeed,
} from "../types";

export const buildProductFeedItemsStepId = "build-product-feed-items";

const PAGE_SIZE = 200;

const PRODUCT_FIELDS = [
  "id",
  "handle",
  "title",
  "subtitle",
  "description",
  "thumbnail",
  "metadata",
  "type_id",
  "images.url",
  "images.rank",
  "categories.id",
  "variants.id",
  "variants.title",
  "variants.sku",
  "variants.ean",
  "variants.upc",
  "variants.barcode",
  "variants.thumbnail",
  "variants.metadata",
  "variants.manage_inventory",
  "variants.allow_backorder",
  "variants.images.url",
  "variants.images.rank",
  "variants.options.value",
  "variants.options.option.title",
  "variants.calculated_price.*",
];

type Query = Omit<RemoteQueryFunction, symbol>;

type Region = {
  id: string;
  currency_code: string;
  automatic_taxes?: boolean | null;
  countries?: { iso_2?: string | null }[] | null;
};

const attributePaths = (options: ProductFeedModuleOptions) =>
  Object.values(options.attributes ?? {}).flatMap((paths) => toPaths(paths));

const resolveRegion = async (
  query: Query,
  feed: ProductFeedDefinition,
): Promise<Region> => {
  if (!feed.region_id && !feed.country_code) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      `Product feed "${feed.handle}" needs a region_id or a country_code`,
    );
  }

  const { data } = await query.graph({
    entity: "region",
    fields: ["id", "currency_code", "automatic_taxes", "countries.iso_2"],
    filters: feed.region_id
      ? { id: feed.region_id }
      : { countries: { iso_2: feed.country_code!.toLowerCase() } },
  });

  const region = data[0] as Region | undefined;
  if (!region) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      `Product feed "${feed.handle}": no region for ${feed.region_id ?? feed.country_code}`,
    );
  }

  return region;
};

const defaultSalesChannelId = async (query: Query) => {
  const { data } = await query.graph({
    entity: "store",
    fields: ["default_sales_channel_id"],
  });

  return (
    (data[0] as { default_sales_channel_id?: string | null } | undefined)
      ?.default_sales_channel_id ?? undefined
  );
};

const listProducts = async (
  query: Query,
  fields: string[],
  filters: Record<string, unknown>,
  region: Region,
  countryCode: string | undefined,
  locale: string | undefined,
) => {
  const products: FeedSourceProduct[] = [];
  for (let skip = 0; ; skip += PAGE_SIZE) {
    const { data, metadata } = await query.graph(
      {
        entity: "product",
        fields,
        filters,
        pagination: { skip, take: PAGE_SIZE, order: { created_at: "ASC" } },
        context: {
          variants: {
            calculated_price: QueryContext({
              region_id: region.id,
              currency_code: region.currency_code,
              ...(countryCode ? { country_code: countryCode } : {}),
            }),
          },
        },
      },
      locale ? { locale } : undefined,
    );

    products.push(...(data as FeedSourceProduct[]));
    if (!data.length || skip + PAGE_SIZE >= (metadata?.count ?? 0)) {
      return products;
    }
  }
};

// Stock in the sales channel's locations, as the store routes compute it.
const addInventoryQuantities = async (
  query: Query,
  products: FeedSourceProduct[],
  salesChannelId: string | undefined,
) => {
  const variants = products
    .flatMap((p) => p.variants ?? [])
    .filter((v) => v.manage_inventory);

  if (!variants.length || !salesChannelId) {
    return;
  }

  const availability = await getVariantAvailability(query, {
    variant_ids: variants.map((v) => v.id),
    sales_channel_id: salesChannelId,
  });

  for (const variant of variants) {
    variant.inventory_quantity = availability[variant.id]?.availability ?? 0;
  }
};

// Tax-inclusive prices, as the store routes compute them, for regions with
// automatic taxes: Google and Meta want the price the customer pays.
const addTaxPrices = async (
  container: MedusaContainer,
  products: FeedSourceProduct[],
  region: Region,
  countryCode: string | undefined,
) => {
  if (!region.automatic_taxes || !countryCode) {
    return;
  }

  const items = products.flatMap((product) =>
    (product.variants ?? [])
      .filter((v) => typeof v.calculated_price?.calculated_amount === "number")
      .map((variant) => ({
        id: variant.id,
        product_id: product.id,
        product_type_id: (product.type_id as string | null) ?? undefined,
        quantity: 1,
        unit_price: variant.calculated_price!.calculated_amount!,
        currency_code: region.currency_code,
      })),
  );

  if (!items.length) {
    return;
  }

  const tax = container.resolve<ITaxModuleService>(Modules.TAX);
  const context: TaxCalculationContext = {
    address: { country_code: countryCode },
  };

  const lines = await tax.getTaxLines(items, context);
  const byVariant = new Map<string, typeof lines>();
  for (const line of lines) {
    const id = (line as { line_item_id: string }).line_item_id;
    byVariant.set(id, [...(byVariant.get(id) ?? []), line]);
  }

  for (const variant of products.flatMap((p) => p.variants ?? [])) {
    const price = variant.calculated_price as
      | (Record<string, unknown> & {
          calculated_amount?: number | null;
          original_amount?: number | null;
        })
      | null
      | undefined;

    if (!price || typeof price.calculated_amount !== "number") {
      continue;
    }

    const taxLines = (byVariant.get(variant.id) ?? []) as Parameters<
      typeof calculateAmountsWithTax
    >[0]["taxLines"];

    price.calculated_amount_with_tax = calculateAmountsWithTax({
      taxLines,
      amount: price.calculated_amount,
      includesTax: !!price.is_calculated_price_tax_inclusive,
    }).priceWithTax;
    if (typeof price.original_amount === "number") {
      price.original_amount_with_tax = calculateAmountsWithTax({
        taxLines,
        amount: price.original_amount,
        includesTax: !!price.is_original_price_tax_inclusive,
      }).priceWithTax;
    }
  }
};

// Loads the published products of a feed, priced in its region with stock in
// its sales channel, and turns them into feed items.
export const buildProductFeedItemsStep = createStep(
  buildProductFeedItemsStepId,
  async (
    input: GenerateProductFeedWorkflowInput,
    { container },
  ): Promise<StepResponse<BuildProductFeedItemsStepOutput>> => {
    const query = container.resolve(ContainerRegistrationKeys.QUERY);
    const service =
      container.resolve<ProductFeedModuleService>(PRODUCT_FEED_MODULE);

    const options = await service.getOptions();
    const definition = await service.getFeedDefinition(input.handle);

    if (!options.storefrontUrl) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Product feeds need the storefrontUrl option",
      );
    }

    const region = await resolveRegion(query, definition);
    const countryCode =
      definition.country_code?.toLowerCase() ??
      (region.countries?.length === 1
        ? (region.countries[0].iso_2 ?? undefined)
        : undefined);

    const salesChannelId =
      definition.sales_channel_id ?? (await defaultSalesChannelId(query));

    const channel = definition.channel ?? "google";
    const format = definition.format ?? "xml";

    const fields = [
      ...new Set([
        ...PRODUCT_FIELDS,
        ...queryFieldsForPaths(attributePaths(options)),
        ...(options.fields ?? []),
      ]),
    ];

    const filters = {
      ...(definition.filters ?? {}),
      status: "published",
      ...(salesChannelId ? { sales_channels: { id: salesChannelId } } : {}),
    };

    const [products, { data: categories }] = await Promise.all([
      listProducts(
        query,
        fields,
        filters,
        region,
        countryCode,
        definition.locale,
      ),
      query.graph(
        {
          entity: "product_category",
          fields: ["id", "name", "handle", "parent_category_id"],
          filters: { is_internal: false, is_active: true },
        },
        definition.locale ? { locale: definition.locale } : undefined,
      ),
    ]);

    await Promise.all([
      addInventoryQuantities(query, products, salesChannelId),
      addTaxPrices(container, products, region, countryCode),
    ]);

    const items = buildFeedItems(products, {
      channel,
      itemsPer: definition.items_per ?? "variant",
      currencyCode: region.currency_code,
      storefrontUrl: options.storefrontUrl,
      productPath: definition.product_path ?? options.productPath,
      variantQueryParam: options.variantQueryParam,
      countryCode,
      locale: definition.locale,
      attributes: options.attributes,
      categories: categories as FeedCategory[],
      categoryMap: options.categoryMap,
      shipping: definition.shipping,
      excludeMetadataKey: options.excludeMetadataKey,
    });

    const feed: ResolvedProductFeed = {
      handle: definition.handle,
      channel,
      format,
      region_id: region.id,
      currency_code: region.currency_code,
      country_code: countryCode,
      locale: definition.locale,
      sales_channel_id: salesChannelId,
      title: definition.title ?? options.title ?? "Products",
      description: definition.description ?? options.description,
      link: options.storefrontUrl,
      self_url: joinUrl(
        options.backendUrl ?? options.storefrontUrl,
        `/product-feeds/${definition.handle}.${format}`,
      ),
    };

    return new StepResponse({ feed, items });
  },
);
