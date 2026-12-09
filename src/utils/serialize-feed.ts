import type {
  ProductFeedFormat,
  ProductFeedItem,
  ProductFeedShipping,
} from "../modules/product-feed/types";
import { escapeCsv, escapeXml } from "./text";
import { formatPrice } from "./feed-items";

export type SerializeFeedOptions = {
  format: ProductFeedFormat;
  currencyCode: string;
  title: string;
  description?: string;
  // The storefront's URL, the channel's <link>.
  link: string;
  // The feed's own URL, for <atom:link rel="self">.
  selfUrl?: string;
  // e.g. "es-ES", for the channel's <language>.
  language?: string;
};

export type SerializedFeed = {
  content: string;
  contentType: string;
};

// Written without the g: prefix, as in Google's RSS example.
const RSS_ELEMENTS = new Set(["title", "link", "description"]);

// CSV column order; other attributes follow in the order they appear.
const CSV_COLUMNS = [
  "id",
  "item_group_id",
  "title",
  "description",
  "availability",
  "condition",
  "price",
  "sale_price",
  "link",
  "image_link",
  "additional_image_link",
  "brand",
  "gtin",
  "mpn",
  "identifier_exists",
  "google_product_category",
  "product_type",
  "color",
  "size",
  "quantity_to_sell_on_facebook",
  "shipping",
];

const isShipping = (
  key: string,
  value: unknown,
): value is ProductFeedShipping[] => key === "shipping" && Array.isArray(value);

// One attribute as XML: arrays repeat the element, objects nest g: elements.
const xmlAttribute = (
  key: string,
  value: unknown,
  currencyCode: string,
  indent: string,
): string => {
  if (value === undefined || value === null || value === "") {
    return "";
  }

  const name = RSS_ELEMENTS.has(key) ? key : `g:${key}`;
  if (isShipping(key, value)) {
    return value
      .map(
        (rate) =>
          `\n${indent}<g:shipping>` +
          `\n${indent}  <g:country>${escapeXml(rate.country)}</g:country>${
            rate.service
              ? `\n${indent}  <g:service>${escapeXml(rate.service)}</g:service>`
              : ""
          }\n${indent}  <g:price>${escapeXml(formatPrice(rate.price, currencyCode))}</g:price>` +
          `\n${indent}</g:shipping>`,
      )
      .join("");
  }

  if (Array.isArray(value)) {
    return value
      .map((entry) => xmlAttribute(key, entry, currencyCode, indent))
      .join("");
  }

  if (typeof value === "object") {
    const inner = Object.entries(value as Record<string, unknown>)
      .map(([k, v]) => xmlAttribute(k, v, currencyCode, `${indent}  `))
      .join("");

    return `\n${indent}<${name}>${inner}\n${indent}</${name}>`;
  }

  return `\n${indent}<${name}>${escapeXml(String(value))}</${name}>`;
};

const toXml = (items: ProductFeedItem[], options: SerializeFeedOptions) => {
  const body = items
    .map(
      (item) =>
        `    <item>${Object.entries(item)
          .map(([key, value]) =>
            xmlAttribute(key, value, options.currencyCode, "      "),
          )
          .join("")}\n    </item>`,
    )
    .join("\n");

  const channel = [
    options.selfUrl
      ? `    <atom:link href="${escapeXml(options.selfUrl)}" rel="self" type="application/rss+xml" />`
      : "",
    `    <title>${escapeXml(options.title)}</title>`,
    `    <link>${escapeXml(options.link)}</link>`,
    `    <description>${escapeXml(options.description ?? options.title)}</description>`,
    options.language
      ? `    <language>${escapeXml(options.language)}</language>`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
${channel}${body ? `\n${body}` : ""}
  </channel>
</rss>
`;
};

// One attribute as a CSV cell: Google and Meta read lists comma separated and
// shipping as country:region:service:price.
const csvCell = (key: string, value: unknown, currencyCode: string): string => {
  if (value === undefined || value === null) {
    return "";
  }

  if (isShipping(key, value)) {
    return value
      .map(
        (rate) =>
          `${rate.country}::${rate.service ?? ""}:${formatPrice(rate.price, currencyCode)}`,
      )
      .join(",");
  }

  if (Array.isArray(value)) {
    return value.map(String).join(",");
  }

  return typeof value === "object" ? JSON.stringify(value) : String(value);
};

const toCsv = (items: ProductFeedItem[], options: SerializeFeedOptions) => {
  const present = new Set(items.flatMap((item) => Object.keys(item)));
  const columns = [
    ...CSV_COLUMNS.filter((column) => present.has(column)),
    ...[...present].filter((column) => !CSV_COLUMNS.includes(column)),
  ];

  // Google and Meta require these even when every item lacks them.
  for (const required of [
    "id",
    "title",
    "description",
    "availability",
    "price",
    "link",
  ]) {
    if (!columns.includes(required)) {
      columns.push(required);
    }
  }

  const rows = items.map((item) =>
    columns
      .map((column) =>
        escapeCsv(csvCell(column, item[column], options.currencyCode)),
      )
      .join(","),
  );

  return `${[columns.join(","), ...rows].join("\n")}\n`;
};

export const serializeFeed = (
  items: ProductFeedItem[],
  options: SerializeFeedOptions,
): SerializedFeed =>
  options.format === "csv"
    ? { content: toCsv(items, options), contentType: "text/csv; charset=utf-8" }
    : {
        content: toXml(items, options),
        contentType: "application/xml; charset=utf-8",
      };
