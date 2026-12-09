import type { ProductFeedItem } from "../../modules/product-feed/types";
import { serializeFeed } from "../serialize-feed";

const items: ProductFeedItem[] = [
  {
    id: "SH-250",
    title: 'Shampoo "Soft" & <Care>',
    description: "Gentle, daily",
    link: "https://shop.test/es/products/shampoo",
    image_link: "https://cdn.test/1.jpg",
    additional_image_link: ["https://cdn.test/2.jpg", "https://cdn.test/3.jpg"],
    availability: "in_stock",
    price: "10.00 EUR",
    sale_price: "8.00 EUR",
    shipping: [{ country: "ES", service: "Standard", price: 4.95 }],
    custom_label_0: "summer",
  },
];

const options = {
  currencyCode: "eur",
  title: "Shop",
  link: "https://shop.test",
  selfUrl: "https://api.shop.test/product-feeds/google.xml",
  language: "es-ES",
};

describe("serializeFeed", () => {
  it("writes RSS 2.0 with Google's namespace", () => {
    const { content, contentType } = serializeFeed(items, {
      ...options,
      format: "xml",
    });

    expect(contentType).toBe("application/xml; charset=utf-8");
    expect(content).toContain(
      '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"',
    );
    expect(content).toContain(
      '<atom:link href="https://api.shop.test/product-feeds/google.xml" rel="self"',
    );
    expect(content).toContain("<language>es-ES</language>");
    expect(content).toContain("<g:id>SH-250</g:id>");
    expect(content).toContain(
      "<title>Shampoo &quot;Soft&quot; &amp; &lt;Care&gt;</title>",
    );
    expect(content).toContain(
      "<g:additional_image_link>https://cdn.test/2.jpg</g:additional_image_link>",
    );
    expect(content).toContain(
      "<g:additional_image_link>https://cdn.test/3.jpg</g:additional_image_link>",
    );
    expect(content).toMatch(
      /<g:shipping>\s*<g:country>ES<\/g:country>\s*<g:service>Standard<\/g:service>\s*<g:price>4.95 EUR<\/g:price>\s*<\/g:shipping>/,
    );
    expect(content).toContain("<g:custom_label_0>summer</g:custom_label_0>");
  });

  it("writes an empty channel when there are no items", () => {
    const { content } = serializeFeed([], { ...options, format: "xml" });

    expect(content).not.toContain("<item>");
    expect(content).toContain("</channel>");
  });

  it("writes CSV with a header, quoted cells and Google's list formats", () => {
    const { content, contentType } = serializeFeed(items, {
      ...options,
      format: "csv",
    });
    const [header, row] = content.trim().split("\n");

    expect(contentType).toBe("text/csv; charset=utf-8");
    expect(header).toBe(
      "id,title,description,availability,price,sale_price,link,image_link,additional_image_link,shipping,custom_label_0",
    );
    expect(row).toBe(
      'SH-250,"Shampoo ""Soft"" & <Care>","Gentle, daily",in_stock,10.00 EUR,8.00 EUR,https://shop.test/es/products/shampoo,https://cdn.test/1.jpg,"https://cdn.test/2.jpg,https://cdn.test/3.jpg",ES::Standard:4.95 EUR,summer',
    );
  });
});
