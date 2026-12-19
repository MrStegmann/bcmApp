import { remoteApiClient } from "../../services/remoteApiClient";
import {
  NetworkOfflineError,
  SyncConflictError,
} from "../../types";

describe("remoteApiClient", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("injects JWT Authorization header and normalizes snapshot DTOs to camelCase", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        serverTime: "2026-12-19T18:10:00Z",
        teams: [
          {
            id: 1,
            name: "Cadete A",
            category: "U16",
            createdAt: "2026-10-30T10:00:00Z",
            updatedAt: "2026-12-19T17:00:00Z",
            version: 2,
          },
        ],
        players: [
          {
            id: 10,
            teamId: 1,
            firstName: "Lucía",
            lastName: "Gómez",
            number: "7",
            jerseyName: "GÓMEZ",
            createdAt: "2026-10-31T10:00:00Z",
            updatedAt: "2026-12-19T17:05:00Z",
            version: 1,
          },
        ],
        games: [
          {
            id: 5,
            team_id: 1,
            opponent: "CB Rivales",
            round: "3",
            date: "2026-12-20",
            status: "pending",
            created_at: "2026-12-10T09:00:00Z",
            updated_at: "2026-12-19T17:10:00Z",
            version: 3,
            result_c1: 12,
            result_c2: 14,
            result_c3: 0,
            result_c4: 0,
            result_extra: 0,
            result_c1_opponent: 10,
            result_c2_opponent: 11,
            result_c3_opponent: 0,
            result_c4_opponent: 0,
            result_extra_opponent: 0,
            fouls_c1: 2,
            fouls_c2: 3,
            fouls_c3: 0,
            fouls_c4: 0,
            fouls_extra: 0,
            fouls_c1_opponent: 1,
            fouls_c2_opponent: 2,
            fouls_c3_opponent: 0,
            fouls_c4_opponent: 0,
            fouls_extra_opponent: 0,
          },
        ],
        playerStats: [
          {
            id: 99,
            game_id: 5,
            player_id: 10,
            minutes: 20,
            seconds: 30,
            t1a: 2,
            t1i: 2,
            t2a: 4,
            t2i: 6,
            t3a: 1,
            t3i: 3,
            oreb: 2,
            dreb: 4,
            asis: 5,
            rec: 1,
            per: 2,
            falt: 2,
            valuation: 17,
            updated_at: "2026-12-19T17:15:00Z",
            version: 1,
          },
        ],
      }),
    });

    const snapshot = await remoteApiClient.getSnapshot("test-jwt-token");

    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/sync\/snapshot$/),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer test-jwt-token",
        }),
      }),
    );

    expect(snapshot.serverTime).toBe("2026-12-19T18:10:00Z");
    expect(snapshot.games[0].teamId).toBe(1);
    expect(snapshot.games[0].resultC1).toBe(12);
    expect(snapshot.games[0].version).toBe(3);
    expect(snapshot.playerStats[0].gameId).toBe(5);
    expect(snapshot.playerStats[0].playerId).toBe(10);
    expect(snapshot.playerStats[0].updatedAt).toBe("2026-12-19T17:15:00Z");
  });

  it("throws SyncConflictError when PUT returns 409 Conflict ProblemDetail", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 409,
      json: async () => ({
        title: "Sync Version Conflict",
        status: 409,
        detail: "Resource version mismatch: expected 1, current 3.",
        expectedVersion: 1,
        currentVersion: 3,
      }),
    });

    await expect(
      remoteApiClient.updateTeam(
        "jwt",
        1,
        { name: "Cadete B", category: "U16" },
        1,
      ),
    ).rejects.toMatchObject({
      name: "SyncConflictError",
      status: 409,
      expectedVersion: 1,
      currentVersion: 3,
    });
  });

  it("treats 404 on DELETE as idempotent success", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 404,
      json: async () => ({ detail: "Not found" }),
    });

    await expect(
      remoteApiClient.deleteTeam("jwt", 999),
    ).resolves.toBeUndefined();
  });

  it("throws NetworkOfflineError when fetch rejects with TypeError", async () => {
    global.fetch = jest
      .fn()
      .mockRejectedValue(new TypeError("Network request failed"));

    await expect(remoteApiClient.getTeams("jwt")).rejects.toBeInstanceOf(
      NetworkOfflineError,
    );
  });
});
