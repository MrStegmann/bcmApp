import { db, initDatabase } from "../../../../db";
import { teams, players, games, playerStats } from "../../../../db/schema";
import { syncQueue } from "../../db/schema";
import { remoteApiClient } from "../../services/remoteApiClient";
import { reachabilityService } from "../../services/reachabilityService";
import { cloudSyncService } from "../../services/cloudSyncService";
import { NetworkOfflineError, ServerUnreachableError } from "../../types";

jest.mock("../../services/remoteApiClient");
jest.mock("../../services/reachabilityService");

const mockApi = remoteApiClient as jest.Mocked<typeof remoteApiClient>;
const mockReachability = reachabilityService as jest.Mocked<
  typeof reachabilityService
>;

describe("cloudSyncService write-through & offline fallback", () => {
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

  it("creates team directly in cloud and updates local cache without queueing when online", async () => {
    mockApi.createTeam.mockResolvedValue({
      id: 501,
      name: "Cloud Team",
      category: "Senior",
      createdAt: "2026-12-19T18:00:00Z",
      updatedAt: "2026-12-19T18:00:00Z",
      version: 1,
    });

    const created = await cloudSyncService.createTeam(
      { name: "Cloud Team", category: "Senior" },
      { userId: 7, token: "jwt-7" },
    );

    expect(created.name).toBe("Cloud Team");
    expect(created.cloudId).toBe(501);
    expect(created.version).toBe(1);
    expect(created.syncedAt).toBeTruthy();

    const queued = await db.select().from(syncQueue);
    expect(queued).toHaveLength(0);
  });

  it("falls back to local SQLite and enqueues create when offline", async () => {
    mockApi.createTeam.mockRejectedValue(new NetworkOfflineError());

    const created = await cloudSyncService.createTeam(
      { name: "Offline Team", category: "U18" },
      { userId: 7, token: "jwt-7" },
    );

    expect(created.name).toBe("Offline Team");
    expect(created.cloudId).toBeNull();
    expect(created.syncedAt).toBeNull();

    const queued = await db.select().from(syncQueue);
    expect(queued).toHaveLength(1);
    expect(queued[0].ownerUserId).toBe(7);
    expect(queued[0].entityType).toBe("team");
    expect(queued[0].operation).toBe("create");
    expect(queued[0].localId).toBe(created.id);
  });

  it("falls back to local SQLite and enqueues update when backend is unreachable", async () => {
    const [inserted] = await db
      .insert(teams)
      .values({
        name: "Synced Team",
        category: "U16",
        cloudId: 700,
        version: 2,
        syncedAt: "2026-12-19T17:00:00Z",
      })
      .returning();

    mockApi.updateTeam.mockRejectedValue(new ServerUnreachableError());

    const updated = await cloudSyncService.updateTeam(
      inserted.id,
      { name: "Updated Offline", category: "U16" },
      { userId: 7, token: "jwt-7" },
    );

    expect(updated.name).toBe("Updated Offline");

    const queued = await db.select().from(syncQueue);
    expect(queued).toHaveLength(1);
    expect(queued[0].operation).toBe("update");
    expect(queued[0].cloudId).toBe(700);
    expect(queued[0].baseVersion).toBe(2);
  });
});
