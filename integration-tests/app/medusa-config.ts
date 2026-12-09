import { defineConfig } from "@medusajs/framework/utils";

// A bare Medusa app that loads this plugin from its build in .medusa/server.
// medusaIntegrationTestRunner overrides the database settings.
module.exports = defineConfig({
  projectConfig: {
    http: {
      storeCors: "http://localhost:8000",
      adminCors: "http://localhost:9000",
      authCors: "http://localhost:8000,http://localhost:9000",
      jwtSecret: "test-jwt-secret",
      cookieSecret: "test-cookie-secret",
    },
  },
  admin: { disable: true },
  plugins: [
    {
      resolve: "@topo-js/medusa-plugin-product-feed",
      options: {
        storefrontUrl: "https://shop.test",
        backendUrl: "https://api.shop.test",
        title: "Test shop",
        feeds: [
          {
            handle: "google-es",
            channel: "google",
            country_code: "es",
            shipping: [{ country: "ES", price: 4.95, free_above: 50 }],
          },
          {
            handle: "meta-es",
            channel: "meta",
            format: "csv",
            country_code: "es",
            items_per: "product",
          },
        ],
      },
    },
  ],
});
