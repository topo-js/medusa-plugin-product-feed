# AGENTS.md

`@topo-js/medusa-plugin-product-feed`: Medusa 2 plugin that publishes Google Merchant Center and Meta Catalog product feeds (RSS 2.0 XML or CSV). Feeds are set up in the plugin options; `generateProductFeedWorkflow` loads the published products priced in the feed's region (tax included), with stock from its sales channel, maps them to feed items, and stores the file in the `productFeed` module, which `GET /product-feeds/:handle` serves. A job regenerates stale feeds; the admin has a settings page. Published to npm under the MIT licence.

## Commands

| Command                             | What                                                                                                                                |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `npm run build`                     | `medusa plugin:build` into `.medusa/server` (the integration tests load this build)                                                 |
| `npm run dev`                       | `medusa plugin:develop`: rebuilds and pushes to the local registry for an app that ran `npx medusa plugin:add`                      |
| `npm run lint` / `npm run lint:fix` | ESLint with `@topo-js/eslint-config/medusa`                                                                                         |
| `npm run typecheck`                 | `tsc --noEmit`                                                                                                                      |
| `npm run test:unit`                 | unit specs, `src/**/__tests__/**/*.unit.spec.ts`, no database                                                                       |
| `npm run test:integration:http`     | HTTP specs in `integration-tests/http`, against the bare app in `integration-tests/app` (Postgres via `DB_*` env vars; build first) |

## Directory Structure

Same folders as Medusa's plugin starter (`npx create-medusa-app --plugin`).

| Path                             | What                                                                                                             |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `src/modules/product-feed`       | `product_feed` model (table `topojs_product_feed`, the last file of each feed), options in `types.ts`            |
| `src/workflows`                  | `generate-product-feed.ts` (hook `productFeedItemsBuilt`), steps `build-product-feed-items`, `save-product-feed` |
| `src/utils`                      | pure builders: `feed-items.ts` (products → items), `serialize-feed.ts` (XML/CSV), `field-path.ts`, `text.ts`     |
| `src/api/product-feeds/[handle]` | public feed route (outside `/store`: crawlers can't send a publishable key)                                      |
| `src/api/admin/product-feeds`    | list and `[handle]/generate`, with `validators.ts`, `middlewares.ts`, `helpers.ts`                               |
| `src/jobs`                       | `generate-product-feeds.ts`, every 15 minutes, regenerates feeds older than `refreshInterval`                    |
| `src/admin`                      | settings page `routes/settings/product-feeds`, i18n en/es under `topojsProductFeed`                              |
| `integration-tests`              | bare test app (`app/medusa-config.ts` with two feeds), auth helpers, HTTP specs                                  |
| `.github/workflows`              | `tests.yml` (lint, typecheck, build, tests with Postgres), `release.yml`                                         |

## Plugin Rules

- **Feed attribute names follow Google's spec** (`id`, `price`, `sale_price`, `availability`...): Meta reads the same ones. Item keys are public API: hook handlers read and write them.
- `src/utils` stays free of container access: everything that queries Medusa lives in `build-product-feed-items.ts`, so the builders are unit tested with plain objects.
- No hard dependency on other plugins (brand, SEO): projects point `attributes` paths at linked modules.
- A failed generation never empties a feed: the last file stays and the error is stored (`recordError`).

## Tests

- Unit: beside the code, `src/<folder>/__tests__/<file>.unit.spec.ts`. Pure logic with no container.
- HTTP: `integration-tests/http/<resource>.spec.ts` with `medusaIntegrationTestRunner` and the headers from `integration-tests/helpers/auth.ts`. Register any hook a spec checks on the imported workflow file, not on the workflows index.
- Locally only lint, typecheck and unit tests; the HTTP specs run in CI (Postgres service).
- Keep these locations; don't move tests elsewhere.

## Off-Limits

- `.medusa/` is build output; never edit it.
- Don't push, tag or publish without the maintainer's go ahead.

## Release

`npm version <patch|minor|major> && git push --follow-tags`; `release.yml` publishes the tag with npm Trusted Publishing (no token). The first version of a new package is published by hand (`npm publish --access public`), then the package's npm settings trust this repository and `release.yml`.

## Medusa Naming and File Layout

Naming and file locations follow Medusa's own docs and the `@medusajs/medusa` / `@medusajs/dashboard` sources. Before inventing a name or a folder, find how Medusa does the same thing (docs, MCP server, or the package in `node_modules`) and copy it. `@topo-js/medusa-plugin-brand` is the reference implementation for every `@topo-js` plugin: when in doubt, copy what it does.

**Backend** (same layout as `node_modules/@medusajs/medusa/dist/api/admin/collections`):

| What               | Where / name                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Module             | `src/modules/<name>/` with `models/`, `service.ts` (`MedusaService({ Model })`), `index.ts` exporting `<NAME>_MODULE`, `migrations/`                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Plugin tables      | prefix every plugin table with `topojs_` so it never clashes with a project's tables: `model.define({ name: "brand", tableName: "topojs_brand" }, …)` and `defineLink(…, { database: { table: "topojs_product_brand" } })`. Keep the entity name, id prefix (`brand_`), module name and URLs (`/admin/brands`) unprefixed, as Medusa's own plugins do                                                                                                                                                                                                                                                  |
| Link               | `src/links/<module-a>-<module-b>.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Workflow           | `src/workflows/<verb>-<resource>.ts` (`createBrandsWorkflow`), steps in `src/workflows/steps/<verb>-<resource>.ts` (`createBrandsStep`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| API route          | `src/api/<admin\|store>/<resource>/route.ts`, `[id]/route.ts`, plus `validators.ts`, `query-config.ts`, `middlewares.ts`, `helpers.ts` beside them                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Body validator     | `validators.ts`, named as in Medusa's [validation guide](https://docs.medusajs.com/learn/fundamentals/api-routes/validation): `<Method><Actor><Action><Resource>Schema` (`PostAdminCreateBrandSchema`), type `...SchemaType` (`PostAdminCreateBrandSchemaType`) for `MedusaRequest<...>`                                                                                                                                                                                                                                                                                                               |
| Query validator    | `Get<Actor><Resource>Schema` for one (`GetAdminBrandSchema`, `createSelectParams()`) and `Get<Actor><Resources>Schema` for lists (`GetStoreBrandsSchema`, `createFindParams()`), type with `SchemaType` suffix                                                                                                                                                                                                                                                                                                                                                                                         |
| Zod in the backend | `import { z } from "@medusajs/framework/zod"`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Extensibility      | every `@topo-js` plugin lets projects add fields without touching it, as core does for products: create and update body validators wrap a base schema with `WithAdditionalData` (`PostAdminCreateBrandSchema = WithAdditionalData(CreateBrandSchema)`), routes pass `additional_data` to the workflow, and each create/update workflow exposes a hook named `<resources><Past>` (`brandsCreated`, `brandsUpdated`) with `createHook(name, { <resources>, additional_data })` returned in `new WorkflowResponse(result, { hooks: [...] })`. List the hooks and an "Extend" example in the plugin README |

**Admin** (`src/admin/`, per the [admin components guides](https://docs.medusajs.com/resources/admin-components)):

| What               | Where / name                                                                                                                                                                                                                                                                                                   |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UI route           | `src/admin/routes/<resource>/page.tsx` with `defineRouteConfig`                                                                                                                                                                                                                                                |
| Detail page        | `src/admin/routes/<resource>/[id]/page.tsx` with `LayoutComposer` (`widgetsZonePrefix: "<resource>.details"`): `<Resource>GeneralSection` (`ActionMenu` with Edit/Delete), `MetadataSection`, `JsonViewSection`; plus `loader` and `handle.breadcrumb`                                                         |
| Route drawers      | parallel routes `[id]/@edit/page.tsx` (path `/<resource>/:id/edit`) and `[id]/@metadata/edit/page.tsx`, rendered with `RouteDrawer`; hooks that need `useRouteModal` go in a child of `RouteDrawer`                                                                                                            |
| Metadata           | every model has `metadata` (`model.json().nullable()`) and the detail page edits it like products do (`components/metadata-section.tsx`, `components/metadata-form.tsx`, validated with `metadataFormSchema`)                                                                                                  |
| Widget             | `src/admin/widgets/<zone-subject>.tsx` with `defineWidgetConfig`                                                                                                                                                                                                                                               |
| Forms              | `src/admin/components/create-<resource>-form.tsx` (`CreateBrandForm`, in a `FocusModal`) and `edit-<resource>-form.tsx` (`EditBrandForm`, in a `Drawer`)                                                                                                                                                       |
| Shared form fields | when create and edit share fields, put them, the `schema` and the value mappers in `src/admin/components/<resource>-form-fields.tsx` (`BrandFormFields`). Keep two forms, not one "upsert" form: Medusa opens create in a `FocusModal` and edit in a `Drawer`, with different hooks and often different fields |
| Form fields        | `Form` (`Form.Field`, `Form.Item`, `Form.Label optional tooltip`, `Form.Control`, `Form.Hint`, `Form.ErrorMessage`) and `HandleInput` from `@medusajs/dashboard/components`; never hand-roll labels, "(Optional)" or the handle's "/" prefix                                                                   |
| Form validation    | a Zod schema named `schema` (`import * as zod from "zod"`), `useForm<zod.infer<typeof schema>>` with `zodResolver(schema)`; reuse the helpers in `@medusajs/dashboard/lib` (`optionalInt`, `optionalFloat`, `metadataFormSchema`, `AddressSchema`, `EmailSchema`, `partialFormValidation`, `castNumber`)       |
| JS SDK             | `src/admin/lib/sdk.ts`                                                                                                                                                                                                                                                                                         |
| Data hooks         | `use<Verb><Resource>` like the dashboard's (`useBrands`, `useCreateBrand`, `useUpdateBrand`, `useDeleteBrand`)                                                                                                                                                                                                 |
| Translations       | `src/admin/i18n/index.ts` + `json/<lang>.json`, keys under a plugin prefix (`topojsBrand.*`)                                                                                                                                                                                                                   |
| Components         | `@medusajs/ui`, `@medusajs/icons` and `@medusajs/dashboard/components` before any custom markup                                                                                                                                                                                                                |

A plugin that imports `@medusajs/dashboard`, `react-hook-form`, `@hookform/resolvers` or `zod` in its admin lists them as `devDependencies` and `peerDependencies`, so the admin bundler leaves them external and the dashboard's own copies are used.
