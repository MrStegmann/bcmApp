import { sqliteTable, integer, text, uniqueIndex, index } from "drizzle-orm/sqlite-core";

export const syncQueue = sqliteTable(
  "sync_queue",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    ownerUserId: integer("owner_user_id").notNull(),
    entityType: text("entity_type").notNull(), // 'team' | 'player' | 'game' | 'player_stat'
    operation: text("operation").notNull(), // 'create' | 'update' | 'delete'
    localId: integer("local_id").notNull(),
    cloudId: integer("cloud_id"),
    baseVersion: integer("base_version"),
    payloadJson: text("payload_json"),
    status: text("status").notNull().default("pending"), // 'pending' | 'syncing' | 'conflict' | 'failed'
    retryCount: integer("retry_count").notNull().default(0),
    lastError: text("last_error"),
    createdAt: text("created_at")
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
    updatedAt: text("updated_at")
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
  },
  (table) => ({
    ownerEntityLocalUnique: uniqueIndex("idx_sync_queue_owner_entity_local").on(
      table.ownerUserId,
      table.entityType,
      table.localId,
    ),
    ownerStatusIdx: index("idx_sync_queue_owner_status").on(
      table.ownerUserId,
      table.status,
    ),
  }),
);

export type SyncQueueRow = typeof syncQueue.$inferSelect;
export type NewSyncQueueRow = typeof syncQueue.$inferInsert;
