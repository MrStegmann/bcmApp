import { db, initDatabase } from "../../../../db";
import { games, players, playerStats, teams } from "../../../../db/schema";
import { syncQueue } from "../../db/schema";
import { syncQueueRepository } from "../../db/syncQueueRepository";
import { remoteApiClient } from "../../services/remoteApiClient";
import { reachabilityService } from "../../services/reachabilityService";
import { cloudSyncService } from "../../services/cloudSyncService";
import { NetworkOfflineError, SyncConflictError } from "../../types";

jest.mock("../../services/remoteApiClient");
jest.mock("../../services/reachabilityService");

const mockApi = remoteApiClient as jest.Mocked<typeof remoteApiClient>;
const mockReachability = reachabilityService as jest.Mocked<
  typeof reachabilityService
>;

describe("cloudSyncService autoSyncPending", () => {
  beforeAll(() => {
    initDatabase();
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    await db.delete(syncQueue);
    await db.delete(playerStats);
    await db.delete(games);
    await db.delete(players);
    await db.delete(teams);
    mockReachability.probe.mockResolvedValue("online");
  });

  it("sends expectedVersion, commits accepted item, and marks 409 conflict item paused", async () => {
    const [teamA] = await db
      .insert(teams)
      .values({ name: "A", cloudId: 10, version: 2 })
      .returning();
    const [teamB] = await db
      .insert(teams)
      .values({ name: "B", cloudId: 20, version: 1 })
      .returning();

    await syncQueueRepository.enqueue({
      ownerUserId: 1,
      entityType: "team",
      operation: "update",
      localId: teamA.id,
      cloudId: 10,
      baseVersion: 2,
      payload: { name: "A Synced" },
    });
    await syncQueueRepository.enqueue({
      ownerUserId: 1,
      entityType: "team",
      operation: "update",
      localId: teamB.id,
      cloudId: 20,
      baseVersion: 1,
      payload: { name: "B Conflict" },
    });

    mockApi.updateTeam
      .mockResolvedValueOnce({
        id: 10,
        name: "A Synced",
        category: null,
        createdAt: "2026-12-19T17:00:00Z",
        updatedAt: "2026-12-19T18:00:00Z",
        version: 3,
      })
      .mockRejectedValueOnce(new SyncConflictError("Version mismatch", 1, 4));

    const result = await cloudSyncService.autoSyncPending(1, "jwt-1");

    expect(mockApi.updateTeam).toHaveBeenCalledWith(
      "jwt-1",
      10,
      { name: "A Synced" },
      2,
    );
    expect(mockApi.updateTeam).toHaveBeenCalledWith(
      "jwt-1",
      20,
      { name: "B Conflict" },
      1,
    );

    expect(result.syncedCount).toBe(1);
    expect(result.conflictCount).toBe(1);

    const remaining = await syncQueueRepository.listByUser(1);
    expect(remaining).toHaveLength(1);
    expect(remaining[0].cloudId).toBe(20);
    expect(remaining[0].status).toBe("conflict");
  });

  it("retains pending entries intact when backend becomes unreachable during auto-sync", async () => {
    const [team] = await db
      .insert(teams)
      .values({ name: "Offline", cloudId: 30, version: 1 })
      .returning();

    await syncQueueRepository.enqueue({
      ownerUserId: 1,
      entityType: "team",
      operation: "update",
      localId: team.id,
      cloudId: 30,
      baseVersion: 1,
      payload: { name: "Still Pending" },
    });

    mockApi.updateTeam.mockRejectedValueOnce(new NetworkOfflineError());

    const result = await cloudSyncService.autoSyncPending(1, "jwt-1");

    expect(result.syncedCount).toBe(0);
    expect(result.failedCount).toBe(1);
    const remaining = await syncQueueRepository.listByUser(1);
    expect(remaining).toHaveLength(1);
  });
});
