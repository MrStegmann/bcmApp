import { db, initDatabase } from "../../../../db";
import { games, players, playerStats, teams } from "../../../../db/schema";
import { syncQueue } from "../../db/schema";
import { syncQueueRepository } from "../../db/syncQueueRepository";
import { remoteApiClient } from "../../services/remoteApiClient";
import { reachabilityService } from "../../services/reachabilityService";
import { cloudSyncService } from "../../services/cloudSyncService";
import { NetworkOfflineError } from "../../types";

jest.mock("../../services/remoteApiClient");
jest.mock("../../services/reachabilityService");

const mockApi = remoteApiClient as jest.Mocked<typeof remoteApiClient>;
const mockReachability = reachabilityService as jest.Mocked<
  typeof reachabilityService
>;

describe("cloudSyncService post-login sync & multi-account isolation", () => {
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

  it("reports clean state and refreshes cache from snapshot when queue is empty", async () => {
    mockApi.getSnapshot.mockResolvedValue({
      serverTime: "2026-12-19T18:00:00Z",
      teams: [
        {
          id: 100,
          name: "Cloud Team",
          category: "U16",
          createdAt: "2026-12-01T10:00:00Z",
          updatedAt: "2026-12-19T17:00:00Z",
          version: 2,
        },
      ],
      players: [],
      games: [],
      playerStats: [],
    });

    const result = await cloudSyncService.checkPostLoginSync(1, "jwt-1");

    expect(result).toEqual({
      hasPending: false,
      pendingCount: 0,
      conflictCount: 0,
      reachability: "online",
    });

    const cachedTeams = await db.select().from(teams);
    expect(cachedTeams).toHaveLength(1);
    expect(cachedTeams[0].cloudId).toBe(100);
    expect(cachedTeams[0].version).toBe(2);
  });

  it("isolates pending sync_queue rows strictly by owner_user_id", async () => {
    await syncQueueRepository.enqueue({
      ownerUserId: 1,
      entityType: "team",
      operation: "create",
      localId: 1,
      payload: { name: "User 1 Offline Team" },
    });

    mockApi.getSnapshot.mockResolvedValue({
      serverTime: "2026-12-19T18:00:00Z",
      teams: [],
      players: [],
      games: [],
      playerStats: [],
    });

    const user2Check = await cloudSyncService.checkPostLoginSync(2, "jwt-2");
    expect(user2Check.hasPending).toBe(false);
    expect(user2Check.pendingCount).toBe(0);

    const user1Check = await cloudSyncService.checkPostLoginSync(1, "jwt-1");
    expect(user1Check.hasPending).toBe(true);
    expect(user1Check.pendingCount).toBe(1);
  });

  it("pushes queue in topological dependency order (team -> player) with cloud_id substitution and forceOverwrite", async () => {
    const [localTeam] = await db
      .insert(teams)
      .values({ name: "Offline Team", category: "U16" })
      .returning();
    const [localPlayer] = await db
      .insert(players)
      .values({
        teamId: localTeam.id,
        firstName: "Lucía",
        lastName: "Gómez",
        number: "7",
      })
      .returning();

    // Enqueue player FIRST to verify sorting enforces team -> player order
    await syncQueueRepository.enqueue({
      ownerUserId: 1,
      entityType: "player",
      operation: "create",
      localId: localPlayer.id,
      payload: {
        teamId: localTeam.id,
        firstName: "Lucía",
        lastName: "Gómez",
        number: "7",
      },
    });
    await syncQueueRepository.enqueue({
      ownerUserId: 1,
      entityType: "team",
      operation: "create",
      localId: localTeam.id,
      payload: { name: "Offline Team", category: "U16" },
    });

    const callOrder: string[] = [];
    mockApi.createTeam.mockImplementation(async () => {
      callOrder.push("team");
      return {
        id: 901,
        name: "Offline Team",
        category: "U16",
        createdAt: "2026-12-19T18:00:00Z",
        updatedAt: "2026-12-19T18:00:00Z",
        version: 1,
      };
    });
    mockApi.createPlayer.mockImplementation(async (_token, payload) => {
      callOrder.push(`player:${payload.teamId}`);
      return {
        id: 951,
        teamId: payload.teamId,
        firstName: "Lucía",
        lastName: "Gómez",
        number: "7",
        jerseyName: null,
        createdAt: "2026-12-19T18:00:00Z",
        updatedAt: "2026-12-19T18:00:00Z",
        version: 1,
      };
    });
    mockApi.getSnapshot.mockResolvedValue({
      serverTime: "2026-12-19T18:01:00Z",
      teams: [],
      players: [],
      games: [],
      playerStats: [],
    });

    const result = await cloudSyncService.confirmSyncLocal(1, "jwt-1");

    expect(callOrder).toEqual(["team", "player:901"]);
    expect(result.syncedCount).toBe(2);
    expect(result.failedCount).toBe(0);
    expect(await syncQueueRepository.listByUser(1)).toHaveLength(0);
  });

  it("commits accepted items individually and keeps failed items pending on partial failure", async () => {
    const [teamA] = await db
      .insert(teams)
      .values({ name: "A", cloudId: 10, version: 1 })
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
      baseVersion: 1,
      payload: { name: "A Updated" },
    });
    await syncQueueRepository.enqueue({
      ownerUserId: 1,
      entityType: "team",
      operation: "update",
      localId: teamB.id,
      cloudId: 20,
      baseVersion: 1,
      payload: { name: "B Updated" },
    });

    mockApi.updateTeam
      .mockResolvedValueOnce({
        id: 10,
        name: "A Updated",
        category: null,
        createdAt: "2026-12-19T17:00:00Z",
        updatedAt: "2026-12-19T18:00:00Z",
        version: 2,
      })
      .mockRejectedValueOnce(new NetworkOfflineError("Dropped"));

    const result = await cloudSyncService.confirmSyncLocal(1, "jwt-1");

    expect(result.syncedCount).toBe(1);
    expect(result.failedCount).toBe(1);
    // forceOverwrite omits expectedVersion
    expect(mockApi.updateTeam).toHaveBeenCalledWith(
      "jwt-1",
      10,
      { name: "A Updated" },
      undefined,
    );

    const remaining = await syncQueueRepository.listByUser(1);
    expect(remaining).toHaveLength(1);
    expect(remaining[0].cloudId).toBe(20);
  });

  it("clears user pending entries and refreshes cache on confirmDiscardLocal", async () => {
    await syncQueueRepository.enqueue({
      ownerUserId: 1,
      entityType: "team",
      operation: "create",
      localId: 1,
      payload: { name: "Discard Me" },
    });
    await syncQueueRepository.enqueue({
      ownerUserId: 2,
      entityType: "team",
      operation: "create",
      localId: 2,
      payload: { name: "Keep User 2" },
    });

    mockApi.getSnapshot.mockResolvedValue({
      serverTime: "2026-12-19T18:00:00Z",
      teams: [
        {
          id: 500,
          name: "Cloud Authoritative",
          category: "Senior",
          createdAt: "2026-12-19T17:00:00Z",
          updatedAt: "2026-12-19T18:00:00Z",
          version: 4,
        },
      ],
      players: [],
      games: [],
      playerStats: [],
    });

    await cloudSyncService.confirmDiscardLocal(1, "jwt-1");

    expect(await syncQueueRepository.listByUser(1)).toHaveLength(0);
    expect(await syncQueueRepository.listByUser(2)).toHaveLength(1);

    const cachedTeams = await db.select().from(teams);
    expect(cachedTeams).toHaveLength(1);
    expect(cachedTeams[0].name).toBe("Cloud Authoritative");
  });
});
