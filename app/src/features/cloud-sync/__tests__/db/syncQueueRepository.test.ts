import { db, initDatabase } from "../../../../db";
import { syncQueue } from "../../db/schema";
import { syncQueueRepository } from "../../db/syncQueueRepository";

describe("syncQueueRepository", () => {
  beforeAll(() => {
    initDatabase();
  });

  beforeEach(async () => {
    await db.delete(syncQueue);
  });

  it("enqueues create, update, and delete entries scoped by owner_user_id", async () => {
    await syncQueueRepository.enqueue({
      ownerUserId: 1,
      entityType: "team",
      operation: "create",
      localId: 10,
      payload: { name: "Cadete A", category: "U16" },
    });

    await syncQueueRepository.enqueue({
      ownerUserId: 2,
      entityType: "team",
      operation: "create",
      localId: 10,
      payload: { name: "Other User Team", category: "Senior" },
    });

    const user1Entries = await syncQueueRepository.listByUser(1);
    const user2Entries = await syncQueueRepository.listByUser(2);

    expect(user1Entries).toHaveLength(1);
    expect(user1Entries[0].ownerUserId).toBe(1);
    expect(user1Entries[0].operation).toBe("create");
    expect(user1Entries[0].cloudId).toBeNull();
    expect(user1Entries[0].baseVersion).toBeNull();
    expect(JSON.parse(user1Entries[0].payloadJson ?? "{}")).toEqual({
      name: "Cadete A",
      category: "U16",
    });

    expect(user2Entries).toHaveLength(1);
    expect(user2Entries[0].ownerUserId).toBe(2);
  });

  it("coalesces create + update into single create with merged payload", async () => {
    await syncQueueRepository.enqueue({
      ownerUserId: 1,
      entityType: "team",
      operation: "create",
      localId: 20,
      payload: { name: "Original", category: "U16" },
    });

    const updated = await syncQueueRepository.enqueue({
      ownerUserId: 1,
      entityType: "team",
      operation: "update",
      localId: 20,
      payload: { name: "Renamed" },
    });

    expect(updated).not.toBeNull();
    expect(updated?.operation).toBe("create");
    expect(JSON.parse(updated?.payloadJson ?? "{}")).toEqual({
      name: "Renamed",
      category: "U16",
    });

    const entries = await syncQueueRepository.listByUser(1);
    expect(entries).toHaveLength(1);
  });

  it("coalesces create + delete by removing the queue row", async () => {
    await syncQueueRepository.enqueue({
      ownerUserId: 1,
      entityType: "player",
      operation: "create",
      localId: 30,
      payload: { firstName: "Lucía", lastName: "Gómez" },
    });

    const result = await syncQueueRepository.enqueue({
      ownerUserId: 1,
      entityType: "player",
      operation: "delete",
      localId: 30,
    });

    expect(result).toBeNull();
    const entries = await syncQueueRepository.listByUser(1);
    expect(entries).toHaveLength(0);
  });

  it("coalesces update + update preserving original baseVersion", async () => {
    await syncQueueRepository.enqueue({
      ownerUserId: 1,
      entityType: "team",
      operation: "update",
      localId: 40,
      cloudId: 100,
      baseVersion: 2,
      payload: { name: "First Edit", category: "U16" },
    });

    const result = await syncQueueRepository.enqueue({
      ownerUserId: 1,
      entityType: "team",
      operation: "update",
      localId: 40,
      cloudId: 100,
      baseVersion: 5, // should NOT overwrite original baseVersion
      payload: { name: "Second Edit" },
    });

    expect(result?.operation).toBe("update");
    expect(result?.baseVersion).toBe(2);
    expect(result?.cloudId).toBe(100);
    expect(JSON.parse(result?.payloadJson ?? "{}")).toEqual({
      name: "Second Edit",
      category: "U16",
    });
  });

  it("coalesces update + delete into delete preserving original baseVersion and clearing payload", async () => {
    await syncQueueRepository.enqueue({
      ownerUserId: 1,
      entityType: "game",
      operation: "update",
      localId: 50,
      cloudId: 200,
      baseVersion: 3,
      payload: { opponent: "Rival X" },
    });

    const result = await syncQueueRepository.enqueue({
      ownerUserId: 1,
      entityType: "game",
      operation: "delete",
      localId: 50,
      cloudId: 200,
      baseVersion: 4,
    });

    expect(result?.operation).toBe("delete");
    expect(result?.payloadJson).toBeNull();
    expect(result?.baseVersion).toBe(3);
    expect(result?.cloudId).toBe(200);
  });

  it("rejects editing a record already queued for delete", async () => {
    await syncQueueRepository.enqueue({
      ownerUserId: 1,
      entityType: "team",
      operation: "delete",
      localId: 60,
      cloudId: 300,
      baseVersion: 1,
    });

    await expect(
      syncQueueRepository.enqueue({
        ownerUserId: 1,
        entityType: "team",
        operation: "update",
        localId: 60,
        cloudId: 300,
        baseVersion: 1,
        payload: { name: "Should Fail" },
      }),
    ).rejects.toThrow("Cannot modify a record already queued for deletion");
  });

  it("tracks pending and conflict counts and supports status updates and removal", async () => {
    const e1 = await syncQueueRepository.enqueue({
      ownerUserId: 1,
      entityType: "team",
      operation: "create",
      localId: 1,
      payload: { name: "A" },
    });
    const e2 = await syncQueueRepository.enqueue({
      ownerUserId: 1,
      entityType: "team",
      operation: "update",
      localId: 2,
      cloudId: 20,
      baseVersion: 1,
      payload: { name: "B" },
    });

    expect(await syncQueueRepository.getCounts(1)).toEqual({
      pendingCount: 2,
      conflictCount: 0,
    });

    await syncQueueRepository.markStatus(e2!.id, "conflict", "Version mismatch");

    expect(await syncQueueRepository.getCounts(1)).toEqual({
      pendingCount: 2,
      conflictCount: 1,
    });

    await syncQueueRepository.removeById(e1!.id);
    expect(await syncQueueRepository.listByUser(1)).toHaveLength(1);

    await syncQueueRepository.clearByUser(1);
    expect(await syncQueueRepository.listByUser(1)).toHaveLength(0);
  });
});
