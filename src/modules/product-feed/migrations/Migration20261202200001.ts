import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261202200001 extends Migration {
  override async up(): Promise<void> {
    this.addSql(
      `create table if not exists "topojs_product_feed" ("id" text not null, "handle" text not null, "content" text null, "content_type" text null, "item_count" integer not null default 0, "generated_at" timestamptz null, "error" text null, "metadata" jsonb null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "topojs_product_feed_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_topojs_product_feed_handle_unique" ON "topojs_product_feed" ("handle") WHERE deleted_at IS NULL;`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_topojs_product_feed_deleted_at" ON "topojs_product_feed" ("deleted_at") WHERE deleted_at IS NULL;`,
    );
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "topojs_product_feed" cascade;`);
  }
}
