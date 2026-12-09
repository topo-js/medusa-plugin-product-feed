import { defineMiddlewares } from "@medusajs/framework/http";
import { adminProductFeedRoutesMiddlewares } from "./admin/product-feeds/middlewares";

export default defineMiddlewares({
  routes: [...adminProductFeedRoutesMiddlewares],
});
