import type { AdditionalData } from "@medusajs/framework/types";
import { z } from "@medusajs/framework/zod";
import { WithAdditionalData } from "@medusajs/medusa/api/utils/validators";

export const GenerateProductFeedSchema = z.object({});

// additional_data reaches the productFeedItemsBuilt hook.
export const PostAdminGenerateProductFeedSchema = WithAdditionalData(
  GenerateProductFeedSchema,
);

export type PostAdminGenerateProductFeedSchemaType = z.infer<
  typeof GenerateProductFeedSchema
> &
  AdditionalData;
