import path from "path";
import { StepResponse } from "@medusajs/framework/workflows-sdk";
import { medusaIntegrationTestRunner } from "@medusajs/test-utils";
// The workflow file, not the workflows index (see AGENTS.md).
import { generateProductFeedWorkflow } from "@topo-js/medusa-plugin-product-feed/workflows/generate-product-feed";
import { createAdminHeaders } from "../helpers/auth";

jest.setTimeout(120 * 1000);

type Headers = { headers: Record<string, string> };

// Adds a custom label when the admin passes one in additional_data.
generateProductFeedWorkflow.hooks.productFeedItemsBuilt(
  ({ items, additional_data }) =>
    new StepResponse(
      additional_data?.custom_label
        ? items.map((item) => ({
            ...item,
            custom_label_0: additional_data.custom_label,
          }))
        : items,
    ),
);

medusaIntegrationTestRunner({
  cwd: path.join(__dirname, "../app"),
  testSuite: ({ api, getContainer }) => {
    describe("Product feeds", () => {
      let admin: Headers;

      beforeEach(async () => {
        admin = await createAdminHeaders(getContainer());

        await api.post(
          "/admin/regions",
          { name: "Spain", currency_code: "eur", countries: ["es"] },
          admin,
        );

        const {
          data: { stores },
        } = await api.get("/admin/stores", admin);

        await api.post(
          "/admin/products",
          {
            title: "T-shirt",
            handle: "t-shirt",
            status: "published",
            description: "<p>Soft &amp; warm</p>",
            thumbnail: "https://cdn.test/t-shirt.jpg",
            options: [{ title: "Size", values: ["S", "M"] }],
            variants: [
              {
                title: "S",
                sku: "TS-S",
                ean: "8410000000001",
                manage_inventory: false,
                options: { Size: "S" },
                prices: [{ currency_code: "eur", amount: 10 }],
              },
              {
                title: "M",
                sku: "TS-M",
                manage_inventory: false,
                options: { Size: "M" },
                prices: [{ currency_code: "eur", amount: 12 }],
              },
            ],
            sales_channels: stores[0].default_sales_channel_id
              ? [{ id: stores[0].default_sales_channel_id }]
              : [],
          },
          admin,
        );

        await api.post(
          "/admin/products",
          {
            title: "Draft",
            handle: "draft",
            status: "draft",
            options: [{ title: "Default", values: ["Default"] }],
            variants: [
              {
                title: "Default",
                options: { Default: "Default" },
                prices: [{ currency_code: "eur", amount: 5 }],
              },
            ],
          },
          admin,
        );
      });

      it("serves a Google feed with one item per variant", async () => {
        const response = await api.get("/product-feeds/google-es.xml");

        expect(response.status).toBe(200);
        expect(response.headers["content-type"]).toContain("application/xml");
        const xml = response.data as string;
        expect(xml).toContain("<title>Test shop</title>");
        expect(xml).toContain("<g:id>TS-S</g:id>");
        expect(xml).toContain("<g:id>TS-M</g:id>");
        expect(xml).toContain("<g:price>10.00 EUR</g:price>");
        expect(xml).toContain("<g:availability>in_stock</g:availability>");
        expect(xml).toContain("<g:gtin>8410000000001</g:gtin>");
        expect(xml).toContain("<description>Soft &amp; warm</description>");
        expect(xml).toMatch(
          /<link>https:\/\/shop\.test\/es\/products\/t-shirt\?v_id=variant_\w+<\/link>/,
        );
        expect(xml).toContain("<g:price>4.95 EUR</g:price>");
        expect(xml).not.toContain("Draft");
      });

      it("serves a Meta CSV feed with one item per product", async () => {
        const response = await api.get("/product-feeds/meta-es.csv");

        expect(response.headers["content-type"]).toContain("text/csv");
        const [header, ...rows] = (response.data as string).trim().split("\n");
        expect(header.split(",")).toEqual(
          expect.arrayContaining(["id", "title", "availability", "price"]),
        );
        expect(rows).toHaveLength(1);
        expect(rows[0]).toContain("in stock");
        expect(rows[0]).toContain("10.00 EUR");
      });

      it("answers 404 for unknown feeds and other formats", async () => {
        const unknown = await api
          .get("/product-feeds/nope.xml")
          .catch((e) => e.response);
        const wrongFormat = await api
          .get("/product-feeds/google-es.csv")
          .catch((e) => e.response);

        expect(unknown.status).toBe(404);
        expect(wrongFormat.status).toBe(404);
      });

      it("lists feeds and regenerates one from the admin", async () => {
        const generated = await api.post(
          "/admin/product-feeds/google-es/generate",
          { additional_data: { custom_label: "summer" } },
          admin,
        );

        expect(generated.data.product_feed).toMatchObject({
          handle: "google-es",
          item_count: 2,
          url: "https://api.shop.test/product-feeds/google-es.xml",
          error: null,
        });

        const feed = await api.get("/product-feeds/google-es");
        expect(feed.data).toContain("<g:custom_label_0>summer</g:custom_label_0>");

        const list = await api.get("/admin/product-feeds", admin);
        expect(list.data.product_feeds.map((f) => f.handle)).toEqual([
          "google-es",
          "meta-es",
        ]);
      });

      it("rejects unauthenticated admin requests", async () => {
        const response = await api
          .get("/admin/product-feeds")
          .catch((e) => e.response);

        expect(response.status).toBe(401);
      });
    });
  },
});
