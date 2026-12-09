import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { sdk } from "./sdk";
import type {
  AdminProductFeedListResponse,
  AdminProductFeedResponse,
} from "./types";

const PRODUCT_FEEDS = "topojs-product-feeds";

export const useProductFeeds = () =>
  useQuery({
    queryKey: [PRODUCT_FEEDS],
    queryFn: () =>
      sdk.client.fetch<AdminProductFeedListResponse>("/admin/product-feeds"),
  });

export const useGenerateProductFeed = () => {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (handle: string) =>
      sdk.client.fetch<AdminProductFeedResponse>(
        `/admin/product-feeds/${handle}/generate`,
        { method: "POST", body: {} },
      ),
    onSettled: () => client.invalidateQueries({ queryKey: [PRODUCT_FEEDS] }),
  });
};
