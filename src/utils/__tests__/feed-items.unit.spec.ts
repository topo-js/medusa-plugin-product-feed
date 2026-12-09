import {
  buildFeedItems,
  categoryPaths,
  type BuildFeedItemsContext,
  type FeedSourceProduct,
} from "../feed-items";

const context = (
  overrides: Partial<BuildFeedItemsContext> = {},
): BuildFeedItemsContext => ({
  channel: "google",
  itemsPer: "variant",
  currencyCode: "eur",
  storefrontUrl: "https://shop.test/",
  countryCode: "es",
  ...overrides,
});

const product = (
  overrides: Partial<FeedSourceProduct> = {},
): FeedSourceProduct => ({
  id: "prod_1",
  handle: "shampoo",
  title: "Shampoo",
  description: "<p>Gentle&nbsp;<b>shampoo</b></p>",
  thumbnail: "https://cdn.test/thumb.jpg",
  images: [
    { url: "https://cdn.test/2.jpg", rank: 2 },
    { url: "https://cdn.test/1.jpg", rank: 1 },
  ],
  metadata: { brand: "Acme" },
  categories: [{ id: "pcat_hair" }, { id: "pcat_shampoo" }],
  variants: [
    {
      id: "variant_1",
      title: "250 ml",
      sku: "SH-250",
      ean: "8410000000001",
      manage_inventory: true,
      allow_backorder: false,
      inventory_quantity: 3,
      options: [{ value: "250 ml", option: { title: "Size" } }],
      calculated_price: { calculated_amount: 8, original_amount: 10 },
    },
    {
      id: "variant_2",
      title: "500 ml",
      sku: "SH-500",
      manage_inventory: true,
      allow_backorder: false,
      inventory_quantity: 0,
      calculated_price: {
        calculated_amount: 12.5,
        original_amount: 12.5,
        calculated_amount_with_tax: 15.125,
        original_amount_with_tax: 15.125,
      },
    },
  ],
  ...overrides,
});

const categories = [
  { id: "pcat_hair", name: "Hair", handle: "hair", parent_category_id: null },
  {
    id: "pcat_shampoo",
    name: "Shampoo",
    handle: "shampoo",
    parent_category_id: "pcat_hair",
  },
];

describe("buildFeedItems", () => {
  it("builds one item per variant, grouped by product", () => {
    const items = buildFeedItems([product()], context());

    expect(items).toHaveLength(2);
    expect(items[0]).toEqual({
      id: "SH-250",
      item_group_id: "prod_1",
      title: "Shampoo - 250 ml",
      description: "Gentle shampoo",
      link: "https://shop.test/es/products/shampoo?v_id=variant_1",
      image_link: "https://cdn.test/thumb.jpg",
      additional_image_link: ["https://cdn.test/1.jpg", "https://cdn.test/2.jpg"],
      availability: "in_stock",
      price: "10.00 EUR",
      sale_price: "8.00 EUR",
      condition: "new",
      brand: "Acme",
      gtin: "8410000000001",
      size: "250 ml",
    });
    // Tax-inclusive amounts win; no GTIN nor MPN -> identifier_exists no.
    expect(items[1]).toMatchObject({
      id: "SH-500",
      availability: "out_of_stock",
      price: "15.13 EUR",
      identifier_exists: "no",
    });
    expect(items[1].sale_price).toBeUndefined();
  });

  it("builds one item per product priced from its cheapest variant", () => {
    const [item, ...rest] = buildFeedItems(
      [product()],
      context({ itemsPer: "product" }),
    );

    expect(rest).toHaveLength(0);
    expect(item).toMatchObject({
      id: "prod_1",
      title: "Shampoo",
      link: "https://shop.test/es/products/shampoo",
      availability: "in_stock",
      price: "10.00 EUR",
      sale_price: "8.00 EUR",
    });
    // Several variants: no single GTIN describes the product.
    expect(item.gtin).toBeUndefined();
    expect(item.item_group_id).toBeUndefined();
  });

  it("uses Meta's availability wording and quantity", () => {
    const items = buildFeedItems([product()], context({ channel: "meta" }));

    expect(items.map((i) => i.availability)).toEqual([
      "in stock",
      "out of stock",
    ]);
    expect(items[0].quantity_to_sell_on_facebook).toBe(3);
    expect(items[0].identifier_exists).toBeUndefined();
  });

  it("marks backorders and unmanaged stock", () => {
    const [backorder, unmanaged] = buildFeedItems(
      [
        product({
          variants: [
            {
              id: "v1",
              manage_inventory: true,
              allow_backorder: true,
              inventory_quantity: 0,
              calculated_price: { calculated_amount: 1 },
            },
            {
              id: "v2",
              manage_inventory: false,
              calculated_price: { calculated_amount: 1 },
            },
          ],
        }),
      ],
      context(),
    );

    expect(backorder.availability).toBe("backorder");
    expect(unmanaged.availability).toBe("in_stock");
  });

  it("maps the deepest category and reads custom attribute paths", () => {
    const [item] = buildFeedItems(
      [
        product({
          brand: { name: "Linked Brand" },
          metadata: { part: "P-1" },
        }),
      ],
      context({
        categories,
        categoryMap: { hair: 486, shampoo: "543615" },
        attributes: {
          brand: ["product.brand.name", "product.metadata.brand"],
          mpn: "product.metadata.part",
          id: "variant.id",
        },
      }),
    );

    expect(item).toMatchObject({
      id: "variant_1",
      brand: "Linked Brand",
      mpn: "P-1",
      google_product_category: "543615",
      product_type: "Hair > Shampoo",
    });
  });

  it("prefers a product's own google_product_category", () => {
    const [item] = buildFeedItems(
      [product({ metadata: { google_product_category: "123" } })],
      context({ categories, categoryMap: { shampoo: 543615 } }),
    );

    expect(item.google_product_category).toBe("123");
  });

  it("adds shipping for Google, free above the threshold", () => {
    const items = buildFeedItems(
      [product()],
      context({
        shipping: [
          { country: "es", service: "Standard", price: 4.95, free_above: 15 },
        ],
      }),
    );

    expect(items[0].shipping).toEqual([
      { country: "ES", service: "Standard", price: 4.95 },
    ]);
    expect(items[1].shipping).toEqual([
      { country: "ES", service: "Standard", price: 0 },
    ]);
    expect(
      buildFeedItems([product()], context({ channel: "meta", shipping: [{ country: "ES", price: 1 }] }))[0]
        .shipping,
    ).toBeUndefined();
  });

  it("leaves out excluded, unpriced and handle-less products", () => {
    const items = buildFeedItems(
      [
        product({ id: "a", metadata: { exclude_from_feeds: true } }),
        product({ id: "b", handle: null }),
        product({
          id: "c",
          variants: [{ id: "v", calculated_price: null }],
        }),
      ],
      context(),
    );

    expect(items).toEqual([]);
  });

  it("fills the product path template", () => {
    const [item] = buildFeedItems(
      [product({ variants: [product().variants![0]] })],
      context({
        productPath: "/{locale}/p/{handle}",
        locale: "es-ES",
        variantQueryParam: false,
      }),
    );

    expect(item.link).toBe("https://shop.test/es-ES/p/shampoo");
  });
});

describe("categoryPaths", () => {
  it("names each category with its parents and survives cycles", () => {
    const paths = categoryPaths([
      ...categories,
      { id: "a", name: "A", parent_category_id: "b" },
      { id: "b", name: "B", parent_category_id: "a" },
    ]);

    expect(paths.get("pcat_shampoo")).toEqual({
      path: "Hair > Shampoo",
      depth: 2,
    });
    expect(paths.get("a")?.path).toBeDefined();
  });
});
