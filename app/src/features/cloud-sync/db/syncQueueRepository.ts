import { and, asc, eq } from "drizzle-orm";
import { db } from "../../../db";
import { syncQueue, SyncQueueRow } from "./schema";
import {
  SyncEntityType,
  SyncOperation,
  SyncQueueEntry,
  SyncQueueStatus,
} from "../types";

export interface EnqueueSyncInput {
  ownerUserId: number;
  entityType: SyncEntityType;
  operation: SyncOperation;
  localId: number;
  cloudId?: number | null;
  baseVersion?: number | null;
  payload?: Record<string, unknown> | null;
}

export interface SyncQueueCounts {
  pendingCount: number;
  conflictCount: number;
}

function mapRow(row: SyncQueueRow): SyncQueueEntry {
  return {
    id: row.id,
    ownerUserId: row.ownerUserId,
    entityType: row.entityType as SyncEntityType,
    operation: row.operation as SyncOperation,
    localId: row.localId,
    cloudId: row.cloudId ?? null,
    baseVersion: row.baseVersion ?? null,
    payloadJson: row.payloadJson ?? null,
    status: row.status as SyncQueueStatus,
    retryCount: row.retryCount,
    lastError: row.lastError ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mergePayloads(
  existingJson: string | null,
  nextPayload: Record<string, unknown> | null | undefined,
): string | null {
  if (!nextPayload) {
    return existingJson;
  }
  if (!existingJson) {
    return JSON.stringify(nextPayload);
  }
  try {
    const prev = JSON.parse(existingJson) as Record<string, unknown>;
    return JSON.stringify({ ...prev, ...nextPayload });
  } catch {
    return JSON.stringify(nextPayload);
  }
}

export const syncQueueRepository = {
  async enqueue(input: EnqueueSyncInput): Promise<SyncQueueEntry | null> {
    const now = new Date().toISOString();
    const existingRows = await db
      .select()
      .from(syncQueue)
      .where(
        and(
          eq(syncQueue.ownerUserId, input.ownerUserId),
          eq(syncQueue.entityType, input.entityType),
          eq(syncQueue.localId, input.localId),
        ),
      );

    const existing = existingRows[0];

    if (!existing) {
      const payloadJson =
        input.operation === "delete"
          ? null
          : input.payload
            ? JSON.stringify(input.payload)
            : null;
      const inserted = await db
        .insert(syncQueue)
        .values({
          ownerUserId: input.ownerUserId,
          entityType: input.entityType,
          operation: input.operation,
          localId: input.localId,
          cloudId: input.operation === "create" ? null : (input.cloudId ?? null),
          baseVersion:
            input.operation === "create" ? null : (input.baseVersion ?? null),
          payloadJson,
          status: "pending",
          retryCount: 0,
          lastError: null,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      return inserted[0] ? mapRow(inserted[0]) : null;
    }

    if (existing.operation === "delete") {
      throw new Error("Cannot modify a record already queued for deletion");
    }

    if (existing.operation === "create" && input.operation === "update") {
      const merged = mergePayloads(existing.payloadJson, input.payload);
      const updated = await db
        .update(syncQueue)
        .set({
          payloadJson: merged,
          status: "pending",
          lastError: null,
          updatedAt: now,
        })
        .where(eq(syncQueue.id, existing.id))
        .returning();
      return updated[0] ? mapRow(updated[0]) : null;
    }

    if (existing.operation === "create" && input.operation === "delete") {
      await db.delete(syncQueue).where(eq(syncQueue.id, existing.id));
      return null;
    }

    if (existing.operation === "update" && input.operation === "update") {
      const merged = mergePayloads(existing.payloadJson, input.payload);
      const updated = await db
        .update(syncQueue)
        .set({
          payloadJson: merged,
          cloudId: existing.cloudId ?? input.cloudId ?? null,
          // Preserve original baseVersion for optimistic concurrency check
          status: "pending",
          lastError: null,
          updatedAt: now,
        })
        .where(eq(syncQueue.id, existing.id))
        .returning();
      return updated[0] ? mapRow(updated[0]) : null;
    }

    if (existing.operation === "update" && input.operation === "delete") {
      const updated = await db
        .update(syncQueue)
        .set({
          operation: "delete",
          payloadJson: null,
          cloudId: existing.cloudId ?? input.cloudId ?? null,
          // Preserve original baseVersion
          status: "pending",
          lastError: null,
          updatedAt: now,
        })
        .where(eq(syncQueue.id, existing.id))
        .returning();
      return updated[0] ? mapRow(updated[0]) : null;
    }

    return mapRow(existing);
  },

  async listByUser(ownerUserId: number): Promise<SyncQueueEntry[]> {
    const rows = await db
      .select()
      .from(syncQueue)
      .where(eq(syncQueue.ownerUserId, ownerUserId))
      .orderBy(asc(syncQueue.id));
    return rows.map(mapRow);
  },

  async getCounts(ownerUserId: number): Promise<SyncQueueCounts> {
    const rows = await db
      .select({ status: syncQueue.status })
      .from(syncQueue)
      .where(eq(syncQueue.ownerUserId, ownerUserId));
    let pendingCount = 0;
    let conflictCount = 0;
    for (const row of rows) {
      pendingCount += 1;
      if (row.status === "conflict") {
        conflictCount += 1;
      }
    }
    return { pendingCount, conflictCount };
  },

  async markStatus(
    id: number,
    status: SyncQueueStatus,
    lastError: string | null = null,
    incrementRetry = false,
  ): Promise<void> {
    const now = new Date().toISOString();
    if (incrementRetry) {
      const existing = await db
        .select({ retryCount: syncQueue.retryCount })
        .from(syncQueue)
        .where(eq(syncQueue.id, id));
      const nextRetry = (existing[0]?.retryCount ?? 0) + 1;
      await db
        .update(syncQueue)
        .set({ status, lastError, retryCount: nextRetry, updatedAt: now })
        .where(eq(syncQueue.id, id));
      return;
    }
    await db
      .update(syncQueue)
      .set({ status, lastError, updatedAt: now })
      .where(eq(syncQueue.id, id));
  },

  async removeById(id: number): Promise<void> {
    await db.delete(syncQueue).where(eq(syncQueue.id, id));
  },

  async clearByUser(ownerUserId: number): Promise<void> {
    await db.delete(syncQueue).where(eq(syncQueue.ownerUserId, ownerUserId));
  },
};
