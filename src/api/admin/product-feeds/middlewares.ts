import {
  type MiddlewareRoute,
  validateAndTransformBody,
} from "@medusajs/framework/http";
import { PostAdminGenerateProductFeedSchema } from "./validators";

export const adminProductFeedRoutesMiddlewares: MiddlewareRoute[] = [
  {
    method: ["POST"],
    matcher: "/admin/product-feeds/:handle/generate",
    middlewares: [validateAndTransformBody(PostAdminGenerateProductFeedSchema)],
  },
];
