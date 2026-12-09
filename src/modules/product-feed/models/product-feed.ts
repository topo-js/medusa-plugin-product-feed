import { model } from "@medusajs/framework/utils";

// The last generated file of a feed set up in the plugin options. The feed's
// settings live in medusa-config.ts; this row only caches its output so the
// public route answers without querying the catalog.
// Table prefixed with "topojs_" so it never clashes with a project's own tables.
const ProductFeed = model.define(
  { name: "product_feed", tableName: "topojs_product_feed" },
  {
    id: model.id({ prefix: "pfeed" }).primaryKey(),
    handle: model.text().unique(),
    content: model.text().nullable(),
    content_type: model.text().nullable(),
    item_count: model.number().default(0),
    generated_at: model.dateTime().nullable(),
    // The last failure, cleared by the next successful generation.
    error: model.text().nullable(),
    metadata: model.json().nullable(),
  },
);

export default ProductFeed;
