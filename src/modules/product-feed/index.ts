import { Module } from "@medusajs/framework/utils";
import ProductFeedModuleService from "./service";

export const PRODUCT_FEED_MODULE = "productFeed";

export default Module(PRODUCT_FEED_MODULE, {
  service: ProductFeedModuleService,
});

export * from "./types";
