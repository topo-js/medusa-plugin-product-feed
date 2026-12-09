import { MedusaError, MedusaService } from "@medusajs/framework/utils";
import ProductFeed from "./models/product-feed";
import type { ProductFeedDefinition, ProductFeedModuleOptions } from "./types";

const DEFAULT_REFRESH_INTERVAL = 60;

// Generated CRUD: listProductFeeds, createProductFeeds, updateProductFeeds...
// The plugin's options (medusa-config.ts) arrive here as the module's options.
class ProductFeedModuleService extends MedusaService({ ProductFeed }) {
  protected readonly options_: ProductFeedModuleOptions;

  // Medusa passes (container, options); both go on to MedusaService.
  constructor(
    ...args: [Record<string, unknown>, ProductFeedModuleOptions?, ...unknown[]]
  ) {
    super(...args);
    const [, options = {}] = args;
    this.options_ = options;
  }

  async getOptions(): Promise<ProductFeedModuleOptions> {
    return this.options_;
  }

  async getFeedDefinitions(): Promise<ProductFeedDefinition[]> {
    return this.options_.feeds ?? [];
  }

  async getFeedDefinition(handle: string): Promise<ProductFeedDefinition> {
    const feed = (await this.getFeedDefinitions()).find(
      (f) => f.handle === handle,
    );

    if (!feed) {
      throw new MedusaError(
        MedusaError.Types.NOT_FOUND,
        `Product feed "${handle}" is not set up`,
      );
    }

    return feed;
  }

  // Keeps the last good file and notes why the new one failed.
  async recordError(handle: string, error: unknown): Promise<void> {
    const message = error instanceof Error ? error.message : String(error);
    const [existing] = await this.listProductFeeds({ handle });
    if (existing) {
      await this.updateProductFeeds({ id: existing.id, error: message });
    } else {
      await this.createProductFeeds({ handle, error: message });
    }
  }

  // Minutes after which the scheduled job regenerates a feed.
  async getRefreshInterval(): Promise<number> {
    return this.options_.refreshInterval ?? DEFAULT_REFRESH_INTERVAL;
  }
}

export default ProductFeedModuleService;
