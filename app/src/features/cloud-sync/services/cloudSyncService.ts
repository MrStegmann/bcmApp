import { eq } from "drizzle-orm";
import { db } from "../../../db";
import { games, players, playerStats, teams } from "../../../db/schema";
import { syncQueueRepository } from "../db/syncQueueRepository";
import { reachabilityService } from "./reachabilityService";
import {
  GamePayload,
  PlayerPayload,
  PlayerStatsPayload,
  remoteApiClient,
  TeamPayload,
} from "./remoteApiClient";
import { useSyncStore } from "../store/useSyncStore";
import {
  NetworkOfflineError,
  NormalizedGameDto,
  NormalizedPlayerDto,
  NormalizedPlayerStatsDto,
  NormalizedTeamDto,
  PostLoginCheckResult,
  ServerUnreachableError,
  SyncBatchResult,
  SyncConflictError,
  SyncEntityType,
  SyncQueueEntry,
  SyncSnapshot,
} from "../types";

export interface SyncAuthContext {
  userId: number;
  token: string;
}

const DEPENDENCY_ORDER: Record<SyncEntityType, number> = {
  team: 1,
  player: 2,
  game: 3,
  player_stat: 4,
};

function isConnectivityError(error: unknown): boolean {
  return (
    error instanceof NetworkOfflineError ||
    error instanceof ServerUnreachableError
  );
}

function updateReachabilityFromError(error: unknown): void {
  if (error instanceof NetworkOfflineError) {
    useSyncStore.getState().setReachability("offline");
  } else if (error instanceof ServerUnreachableError) {
    useSyncStore.getState().setReachability("unreachable");
  }
}

function sortEntriesForPush(entries: SyncQueueEntry[]): SyncQueueEntry[] {
  return [...entries].sort((a, b) => {
    const isDeleteA = a.operation === "delete";
    const isDeleteB = b.operation === "delete";
    if (isDeleteA !== isDeleteB) {
      return isDeleteA ? 1 : -1; // creates/updates before deletes
    }
    const orderDiff =
      DEPENDENCY_ORDER[a.entityType] - DEPENDENCY_ORDER[b.entityType];
    if (orderDiff !== 0) {
      return isDeleteA ? -orderDiff : orderDiff; // reverse order for deletes
    }
    return a.id - b.id;
  });
}

async function resolveTeamCloudId(localTeamId: number): Promise<number | null> {
  const rows = await db
    .select({ cloudId: teams.cloudId })
    .from(teams)
    .where(eq(teams.id, localTeamId));
  return rows[0]?.cloudId ?? null;
}

async function resolvePlayerCloudId(
  localPlayerId: number,
): Promise<number | null> {
  const rows = await db
    .select({ cloudId: players.cloudId })
    .from(players)
    .where(eq(players.id, localPlayerId));
  return rows[0]?.cloudId ?? null;
}

async function resolveGameCloudId(localGameId: number): Promise<number | null> {
  const rows = await db
    .select({ cloudId: games.cloudId })
    .from(games)
    .where(eq(games.id, localGameId));
  return rows[0]?.cloudId ?? null;
}

async function applySnapshotToLocalCache(snapshot: SyncSnapshot): Promise<void> {
  const syncedAt = snapshot.serverTime || new Date().toISOString();

  // Clear local read-only cache in FK-safe order and repopulate from cloud snapshot
  await db.delete(playerStats);
  await db.delete(games);
  await db.delete(players);
  await db.delete(teams);

  const teamCloudToLocal = new Map<number, number>();
  for (const t of snapshot.teams) {
    const [row] = await db
      .insert(teams)
      .values({
        name: t.name,
        category: t.category ?? null,
        createdAt: t.createdAt,
        cloudId: t.id,
        version: t.version,
        syncedAt,
      })
      .returning();
    if (row) teamCloudToLocal.set(t.id, row.id);
  }

  const playerCloudToLocal = new Map<number, number>();
  for (const p of snapshot.players) {
    const localTeamId = teamCloudToLocal.get(p.teamId);
    if (!localTeamId) continue;
    const [row] = await db
      .insert(players)
      .values({
        teamId: localTeamId,
        firstName: p.firstName,
        lastName: p.lastName,
        number: p.number,
        jerseyName: p.jerseyName ?? null,
        createdAt: p.createdAt,
        cloudId: p.id,
        version: p.version,
        syncedAt,
      })
      .returning();
    if (row) playerCloudToLocal.set(p.id, row.id);
  }

  const gameCloudToLocal = new Map<number, number>();
  for (const g of snapshot.games) {
    const localTeamId = teamCloudToLocal.get(g.teamId);
    if (!localTeamId) continue;
    const [row] = await db
      .insert(games)
      .values({
        teamId: localTeamId,
        opponent: g.opponent,
        round: g.round,
        date: g.date,
        status: g.status,
        createdAt: g.createdAt,
        resultC1: g.resultC1,
        resultC2: g.resultC2,
        resultC3: g.resultC3,
        resultC4: g.resultC4,
        resultExtra: g.resultExtra,
        resultC1Opponent: g.resultC1Opponent,
        resultC2Opponent: g.resultC2Opponent,
        resultC3Opponent: g.resultC3Opponent,
        resultC4Opponent: g.resultC4Opponent,
        resultExtraOpponent: g.resultExtraOpponent,
        foulsC1: g.foulsC1,
        foulsC2: g.foulsC2,
        foulsC3: g.foulsC3,
        foulsC4: g.foulsC4,
        foulsExtra: g.foulsExtra,
        foulsC1Opponent: g.foulsC1Opponent,
        foulsC2Opponent: g.foulsC2Opponent,
        foulsC3Opponent: g.foulsC3Opponent,
        foulsC4Opponent: g.foulsC4Opponent,
        foulsExtraOpponent: g.foulsExtraOpponent,
        cloudId: g.id,
        version: g.version,
        syncedAt,
      })
      .returning();
    if (row) gameCloudToLocal.set(g.id, row.id);
  }

  for (const s of snapshot.playerStats) {
    const localGameId = gameCloudToLocal.get(s.gameId);
    const localPlayerId = playerCloudToLocal.get(s.playerId);
    if (!localGameId || !localPlayerId) continue;
    await db.insert(playerStats).values({
      gameId: localGameId,
      playerId: localPlayerId,
      minutes: s.minutes,
      seconds: s.seconds,
      t1a: s.t1a,
      t1i: s.t1i,
      t2a: s.t2a,
      t2i: s.t2i,
      t3a: s.t3a,
      t3i: s.t3i,
      oreb: s.oreb,
      dreb: s.dreb,
      asis: s.asis,
      rec: s.rec,
      per: s.per,
      falt: s.falt,
      valuation: s.valuation,
      cloudId: s.id,
      version: s.version,
      syncedAt,
    });
  }
}

async function upsertTeamFromCloud(dto: NormalizedTeamDto) {
  const syncedAt = new Date().toISOString();
  const existing = await db
    .select()
    .from(teams)
    .where(eq(teams.cloudId, dto.id));
  if (existing[0]) {
    const [updated] = await db
      .update(teams)
      .set({
        name: dto.name,
        category: dto.category ?? null,
        version: dto.version,
        syncedAt,
      })
      .where(eq(teams.id, existing[0].id))
      .returning();
    return updated;
  }
  const [inserted] = await db
    .insert(teams)
    .values({
      name: dto.name,
      category: dto.category ?? null,
      createdAt: dto.createdAt,
      cloudId: dto.id,
      version: dto.version,
      syncedAt,
    })
    .returning();
  return inserted;
}

async function upsertPlayerFromCloud(
  dto: NormalizedPlayerDto,
  localTeamId: number,
) {
  const syncedAt = new Date().toISOString();
  const existing = await db
    .select()
    .from(players)
    .where(eq(players.cloudId, dto.id));
  if (existing[0]) {
    const [updated] = await db
      .update(players)
      .set({
        teamId: localTeamId,
        firstName: dto.firstName,
        lastName: dto.lastName,
        number: dto.number,
        jerseyName: dto.jerseyName ?? null,
        version: dto.version,
        syncedAt,
      })
      .where(eq(players.id, existing[0].id))
      .returning();
    return updated;
  }
  const [inserted] = await db
    .insert(players)
    .values({
      teamId: localTeamId,
      firstName: dto.firstName,
      lastName: dto.lastName,
      number: dto.number,
      jerseyName: dto.jerseyName ?? null,
      createdAt: dto.createdAt,
      cloudId: dto.id,
      version: dto.version,
      syncedAt,
    })
    .returning();
  return inserted;
}

async function upsertGameFromCloud(
  dto: NormalizedGameDto,
  localTeamId: number,
) {
  const syncedAt = new Date().toISOString();
  const existing = await db
    .select()
    .from(games)
    .where(eq(games.cloudId, dto.id));
  const values = {
    teamId: localTeamId,
    opponent: dto.opponent,
    round: dto.round,
    date: dto.date,
    status: dto.status,
    resultC1: dto.resultC1,
    resultC2: dto.resultC2,
    resultC3: dto.resultC3,
    resultC4: dto.resultC4,
    resultExtra: dto.resultExtra,
    resultC1Opponent: dto.resultC1Opponent,
    resultC2Opponent: dto.resultC2Opponent,
    resultC3Opponent: dto.resultC3Opponent,
    resultC4Opponent: dto.resultC4Opponent,
    resultExtraOpponent: dto.resultExtraOpponent,
    foulsC1: dto.foulsC1,
    foulsC2: dto.foulsC2,
    foulsC3: dto.foulsC3,
    foulsC4: dto.foulsC4,
    foulsExtra: dto.foulsExtra,
    foulsC1Opponent: dto.foulsC1Opponent,
    foulsC2Opponent: dto.foulsC2Opponent,
    foulsC3Opponent: dto.foulsC3Opponent,
    foulsC4Opponent: dto.foulsC4Opponent,
    foulsExtraOpponent: dto.foulsExtraOpponent,
    version: dto.version,
    syncedAt,
  };
  if (existing[0]) {
    const [updated] = await db
      .update(games)
      .set(values)
      .where(eq(games.id, existing[0].id))
      .returning();
    return updated;
  }
  const [inserted] = await db
    .insert(games)
    .values({ ...values, createdAt: dto.createdAt, cloudId: dto.id })
    .returning();
  return inserted;
}

async function upsertPlayerStatsFromCloud(
  dto: NormalizedPlayerStatsDto,
  localGameId: number,
  localPlayerId: number,
) {
  const syncedAt = new Date().toISOString();
  const existing = await db
    .select()
    .from(playerStats)
    .where(eq(playerStats.cloudId, dto.id));
  const values = {
    gameId: localGameId,
    playerId: localPlayerId,
    minutes: dto.minutes,
    seconds: dto.seconds,
    t1a: dto.t1a,
    t1i: dto.t1i,
    t2a: dto.t2a,
    t2i: dto.t2i,
    t3a: dto.t3a,
    t3i: dto.t3i,
    oreb: dto.oreb,
    dreb: dto.dreb,
    asis: dto.asis,
    rec: dto.rec,
    per: dto.per,
    falt: dto.falt,
    valuation: dto.valuation,
    version: dto.version,
    syncedAt,
  };
  if (existing[0]) {
    const [updated] = await db
      .update(playerStats)
      .set(values)
      .where(eq(playerStats.id, existing[0].id))
      .returning();
    return updated;
  }
  const [inserted] = await db
    .insert(playerStats)
    .values({ ...values, cloudId: dto.id })
    .returning();
  return inserted;
}

async function pushQueueEntry(
  entry: SyncQueueEntry,
  token: string,
  forceOverwrite: boolean,
): Promise<void> {
  const now = new Date().toISOString();
  const expectedVersion = forceOverwrite ? undefined : entry.baseVersion;
  const payload = entry.payloadJson
    ? (JSON.parse(entry.payloadJson) as Record<string, unknown>)
    : {};

  if (entry.entityType === "team") {
    if (entry.operation === "create") {
      const dto = await remoteApiClient.createTeam(
        token,
        payload as unknown as TeamPayload,
      );
      await db
        .update(teams)
        .set({ cloudId: dto.id, version: dto.version, syncedAt: now })
        .where(eq(teams.id, entry.localId));
      return;
    }
    if (entry.operation === "update" && entry.cloudId) {
      const dto = await remoteApiClient.updateTeam(
        token,
        entry.cloudId,
        payload as unknown as TeamPayload,
        expectedVersion,
      );
      await db
        .update(teams)
        .set({ version: dto.version, syncedAt: now })
        .where(eq(teams.id, entry.localId));
      return;
    }
    if (entry.operation === "delete" && entry.cloudId) {
      await remoteApiClient.deleteTeam(token, entry.cloudId);
      return;
    }
    return;
  }

  if (entry.entityType === "player") {
    if (entry.operation === "create") {
      const localTeamId = Number(payload.teamId);
      const teamCloudId = await resolveTeamCloudId(localTeamId);
      if (!teamCloudId) {
        throw new Error("El equipo asociado aún no está sincronizado.");
      }
      const dto = await remoteApiClient.createPlayer(token, {
        ...(payload as unknown as PlayerPayload),
        teamId: teamCloudId,
      });
      await db
        .update(players)
        .set({ cloudId: dto.id, version: dto.version, syncedAt: now })
        .where(eq(players.id, entry.localId));
      return;
    }
    if (entry.operation === "update" && entry.cloudId) {
      const localTeamId = Number(payload.teamId);
      const teamCloudId =
        (await resolveTeamCloudId(localTeamId)) ?? localTeamId;
      const dto = await remoteApiClient.updatePlayer(
        token,
        entry.cloudId,
        { ...(payload as unknown as PlayerPayload), teamId: teamCloudId },
        expectedVersion,
      );
      await db
        .update(players)
        .set({ version: dto.version, syncedAt: now })
        .where(eq(players.id, entry.localId));
      return;
    }
    if (entry.operation === "delete" && entry.cloudId) {
      await remoteApiClient.deletePlayer(token, entry.cloudId);
      return;
    }
    return;
  }

  if (entry.entityType === "game") {
    if (entry.operation === "create") {
      const localTeamId = Number(payload.teamId);
      const teamCloudId = await resolveTeamCloudId(localTeamId);
      if (!teamCloudId) {
        throw new Error("El equipo asociado aún no está sincronizado.");
      }
      const dto = await remoteApiClient.createGame(token, {
        ...(payload as unknown as GamePayload),
        teamId: teamCloudId,
      });
      await db
        .update(games)
        .set({ cloudId: dto.id, version: dto.version, syncedAt: now })
        .where(eq(games.id, entry.localId));
      return;
    }
    if (entry.operation === "update" && entry.cloudId) {
      const localTeamId = Number(payload.teamId);
      const teamCloudId =
        (await resolveTeamCloudId(localTeamId)) ?? localTeamId;
      const dto = await remoteApiClient.updateGame(
        token,
        entry.cloudId,
        { ...(payload as unknown as GamePayload), teamId: teamCloudId },
        expectedVersion,
      );
      await db
        .update(games)
        .set({ version: dto.version, syncedAt: now })
        .where(eq(games.id, entry.localId));
      return;
    }
    if (entry.operation === "delete" && entry.cloudId) {
      await remoteApiClient.deleteGame(token, entry.cloudId);
      return;
    }
    return;
  }

  if (entry.entityType === "player_stat") {
    if (entry.operation === "create") {
      const localGameId = Number(payload.gameId);
      const localPlayerId = Number(payload.playerId);
      const gameCloudId = await resolveGameCloudId(localGameId);
      const playerCloudId = await resolvePlayerCloudId(localPlayerId);
      if (!gameCloudId || !playerCloudId) {
        throw new Error(
          "El partido o la jugadora asociados aún no están sincronizados.",
        );
      }
      const dto = await remoteApiClient.createPlayerStats(token, {
        ...(payload as unknown as PlayerStatsPayload),
        gameId: gameCloudId,
        playerId: playerCloudId,
      });
      await db
        .update(playerStats)
        .set({ cloudId: dto.id, version: dto.version, syncedAt: now })
        .where(eq(playerStats.id, entry.localId));
      return;
    }
    if (entry.operation === "update" && entry.cloudId) {
      const localGameId = Number(payload.gameId);
      const localPlayerId = Number(payload.playerId);
      const gameCloudId =
        (await resolveGameCloudId(localGameId)) ?? localGameId;
      const playerCloudId =
        (await resolvePlayerCloudId(localPlayerId)) ?? localPlayerId;
      const dto = await remoteApiClient.updatePlayerStats(
        token,
        entry.cloudId,
        {
          ...(payload as unknown as PlayerStatsPayload),
          gameId: gameCloudId,
          playerId: playerCloudId,
        },
        expectedVersion,
      );
      await db
        .update(playerStats)
        .set({ version: dto.version, syncedAt: now })
        .where(eq(playerStats.id, entry.localId));
      return;
    }
    if (entry.operation === "delete" && entry.cloudId) {
      await remoteApiClient.deletePlayerStats(token, entry.cloudId);
      return;
    }
  }
}

async function pushQueueItems(
  userId: number,
  token: string,
  options: { forceOverwrite: boolean },
): Promise<SyncBatchResult> {
  const entries = sortEntriesForPush(
    await syncQueueRepository.listByUser(userId),
  );
  let syncedCount = 0;
  let conflictCount = 0;
  let failedCount = 0;
  let lastError: string | null = null;

  for (const entry of entries) {
    try {
      await pushQueueEntry(entry, token, options.forceOverwrite);
      await syncQueueRepository.removeById(entry.id);
      syncedCount += 1;
    } catch (error) {
      if (error instanceof SyncConflictError) {
        conflictCount += 1;
        lastError = error.message;
        await syncQueueRepository.markStatus(
          entry.id,
          "conflict",
          error.message,
          false,
        );
        continue;
      }

      if (isConnectivityError(error)) {
        updateReachabilityFromError(error);
      }

      failedCount += 1;
      lastError =
        error instanceof Error
          ? error.message
          : "Error al sincronizar un cambio pendiente.";
      await syncQueueRepository.markStatus(
        entry.id,
        "failed",
        lastError,
        true,
      );
    }
  }

  await useSyncStore.getState().refreshCounts(userId);
  return { syncedCount, conflictCount, failedCount, lastError };
}

export const cloudSyncService = {
  applySnapshotToLocalCache,

  async refreshFromCloud(token: string): Promise<boolean> {
    try {
      const snapshot = await remoteApiClient.getSnapshot(token);
      useSyncStore.getState().setReachability("online");
      await applySnapshotToLocalCache(snapshot);
      return true;
    } catch (error) {
      if (isConnectivityError(error)) {
        updateReachabilityFromError(error);
        return false;
      }
      throw error;
    }
  },

  async createTeam(payload: TeamPayload, auth: SyncAuthContext) {
    const now = new Date().toISOString();
    try {
      const dto = await remoteApiClient.createTeam(auth.token, payload);
      useSyncStore.getState().setReachability("online");
      const [inserted] = await db
        .insert(teams)
        .values({
          name: dto.name,
          category: dto.category ?? null,
          createdAt: dto.createdAt,
          cloudId: dto.id,
          version: dto.version,
          syncedAt: now,
        })
        .returning();
      return inserted;
    } catch (error) {
      if (!isConnectivityError(error)) {
        throw error;
      }
      updateReachabilityFromError(error);
      const [inserted] = await db
        .insert(teams)
        .values({
          name: payload.name,
          category: payload.category ?? null,
          createdAt: now,
          cloudId: null,
          version: null,
          syncedAt: null,
        })
        .returning();
      await syncQueueRepository.enqueue({
        ownerUserId: auth.userId,
        entityType: "team",
        operation: "create",
        localId: inserted.id,
        payload: {
          name: payload.name,
          category: payload.category ?? null,
        },
      });
      await useSyncStore.getState().refreshCounts(auth.userId);
      return inserted;
    }
  },

  async updateTeam(
    localId: number,
    payload: TeamPayload,
    auth: SyncAuthContext,
  ) {
    const now = new Date().toISOString();
    const existingRows = await db
      .select()
      .from(teams)
      .where(eq(teams.id, localId));
    const existing = existingRows[0];
    if (!existing) {
      throw new Error(`Team ${localId} not found locally`);
    }

    if (existing.cloudId) {
      try {
        const dto = await remoteApiClient.updateTeam(
          auth.token,
          existing.cloudId,
          payload,
          existing.version ?? undefined,
        );
        useSyncStore.getState().setReachability("online");
        const [updated] = await db
          .update(teams)
          .set({
            name: dto.name,
            category: dto.category ?? null,
            version: dto.version,
            syncedAt: now,
          })
          .where(eq(teams.id, localId))
          .returning();
        return updated;
      } catch (error) {
        if (!isConnectivityError(error)) {
          throw error;
        }
        updateReachabilityFromError(error);
      }
    }

    const [updated] = await db
      .update(teams)
      .set({
        name: payload.name,
        category: payload.category ?? null,
        syncedAt: null,
      })
      .where(eq(teams.id, localId))
      .returning();

    await syncQueueRepository.enqueue({
      ownerUserId: auth.userId,
      entityType: "team",
      operation: "update",
      localId,
      cloudId: existing.cloudId ?? null,
      baseVersion: existing.version ?? null,
      payload: { name: payload.name, category: payload.category ?? null },
    });
    await useSyncStore.getState().refreshCounts(auth.userId);
    return updated;
  },

  async deleteTeam(localId: number, auth: SyncAuthContext): Promise<void> {
    const existingRows = await db
      .select()
      .from(teams)
      .where(eq(teams.id, localId));
    const existing = existingRows[0];
    if (!existing) return;

    if (existing.cloudId) {
      try {
        await remoteApiClient.deleteTeam(auth.token, existing.cloudId);
        useSyncStore.getState().setReachability("online");
        await db.delete(teams).where(eq(teams.id, localId));
        return;
      } catch (error) {
        if (!isConnectivityError(error)) {
          throw error;
        }
        updateReachabilityFromError(error);
      }
    }

    await db.delete(teams).where(eq(teams.id, localId));
    await syncQueueRepository.enqueue({
      ownerUserId: auth.userId,
      entityType: "team",
      operation: "delete",
      localId,
      cloudId: existing.cloudId ?? null,
      baseVersion: existing.version ?? null,
    });
    await useSyncStore.getState().refreshCounts(auth.userId);
  },

  async createPlayer(payload: PlayerPayload, auth: SyncAuthContext) {
    const now = new Date().toISOString();
    const teamCloudId = await resolveTeamCloudId(payload.teamId);

    if (teamCloudId) {
      try {
        const dto = await remoteApiClient.createPlayer(auth.token, {
          ...payload,
          teamId: teamCloudId,
        });
        useSyncStore.getState().setReachability("online");
        return upsertPlayerFromCloud(dto, payload.teamId);
      } catch (error) {
        if (!isConnectivityError(error)) {
          throw error;
        }
        updateReachabilityFromError(error);
      }
    }

    const [inserted] = await db
      .insert(players)
      .values({
        teamId: payload.teamId,
        firstName: payload.firstName,
        lastName: payload.lastName,
        number: payload.number,
        jerseyName: payload.jerseyName ?? null,
        createdAt: now,
        cloudId: null,
        version: null,
        syncedAt: null,
      })
      .returning();
    await syncQueueRepository.enqueue({
      ownerUserId: auth.userId,
      entityType: "player",
      operation: "create",
      localId: inserted.id,
      payload: { ...payload },
    });
    await useSyncStore.getState().refreshCounts(auth.userId);
    return inserted;
  },

  async updatePlayer(
    localId: number,
    payload: PlayerPayload,
    auth: SyncAuthContext,
  ) {
    const now = new Date().toISOString();
    const existingRows = await db
      .select()
      .from(players)
      .where(eq(players.id, localId));
    const existing = existingRows[0];
    if (!existing) {
      throw new Error(`Player ${localId} not found locally`);
    }

    const teamCloudId = await resolveTeamCloudId(payload.teamId);
    if (existing.cloudId && teamCloudId) {
      try {
        const dto = await remoteApiClient.updatePlayer(
          auth.token,
          existing.cloudId,
          { ...payload, teamId: teamCloudId },
          existing.version ?? undefined,
        );
        useSyncStore.getState().setReachability("online");
        const [updated] = await db
          .update(players)
          .set({
            teamId: payload.teamId,
            firstName: dto.firstName,
            lastName: dto.lastName,
            number: dto.number,
            jerseyName: dto.jerseyName ?? null,
            version: dto.version,
            syncedAt: now,
          })
          .where(eq(players.id, localId))
          .returning();
        return updated;
      } catch (error) {
        if (!isConnectivityError(error)) {
          throw error;
        }
        updateReachabilityFromError(error);
      }
    }

    const [updated] = await db
      .update(players)
      .set({
        teamId: payload.teamId,
        firstName: payload.firstName,
        lastName: payload.lastName,
        number: payload.number,
        jerseyName: payload.jerseyName ?? null,
        syncedAt: null,
      })
      .where(eq(players.id, localId))
      .returning();

    await syncQueueRepository.enqueue({
      ownerUserId: auth.userId,
      entityType: "player",
      operation: "update",
      localId,
      cloudId: existing.cloudId ?? null,
      baseVersion: existing.version ?? null,
      payload: { ...payload },
    });
    await useSyncStore.getState().refreshCounts(auth.userId);
    return updated;
  },

  async deletePlayer(localId: number, auth: SyncAuthContext): Promise<void> {
    const existingRows = await db
      .select()
      .from(players)
      .where(eq(players.id, localId));
    const existing = existingRows[0];
    if (!existing) return;

    if (existing.cloudId) {
      try {
        await remoteApiClient.deletePlayer(auth.token, existing.cloudId);
        useSyncStore.getState().setReachability("online");
        await db.delete(players).where(eq(players.id, localId));
        return;
      } catch (error) {
        if (!isConnectivityError(error)) {
          throw error;
        }
        updateReachabilityFromError(error);
      }
    }

    await db.delete(players).where(eq(players.id, localId));
    await syncQueueRepository.enqueue({
      ownerUserId: auth.userId,
      entityType: "player",
      operation: "delete",
      localId,
      cloudId: existing.cloudId ?? null,
      baseVersion: existing.version ?? null,
    });
    await useSyncStore.getState().refreshCounts(auth.userId);
  },

  async createGame(payload: GamePayload, auth: SyncAuthContext) {
    const now = new Date().toISOString();
    const teamCloudId = await resolveTeamCloudId(payload.teamId);

    if (teamCloudId) {
      try {
        const dto = await remoteApiClient.createGame(auth.token, {
          ...payload,
          teamId: teamCloudId,
        });
        useSyncStore.getState().setReachability("online");
        return upsertGameFromCloud(dto, payload.teamId);
      } catch (error) {
        if (!isConnectivityError(error)) {
          throw error;
        }
        updateReachabilityFromError(error);
      }
    }

    const [inserted] = await db
      .insert(games)
      .values({
        teamId: payload.teamId,
        opponent: payload.opponent,
        round: payload.round,
        date: payload.date,
        status: payload.status ?? "pending",
        createdAt: now,
        resultC1: payload.resultC1 ?? 0,
        resultC2: payload.resultC2 ?? 0,
        resultC3: payload.resultC3 ?? 0,
        resultC4: payload.resultC4 ?? 0,
        resultExtra: payload.resultExtra ?? 0,
        resultC1Opponent: payload.resultC1Opponent ?? 0,
        resultC2Opponent: payload.resultC2Opponent ?? 0,
        resultC3Opponent: payload.resultC3Opponent ?? 0,
        resultC4Opponent: payload.resultC4Opponent ?? 0,
        resultExtraOpponent: payload.resultExtraOpponent ?? 0,
        foulsC1: payload.foulsC1 ?? 0,
        foulsC2: payload.foulsC2 ?? 0,
        foulsC3: payload.foulsC3 ?? 0,
        foulsC4: payload.foulsC4 ?? 0,
        foulsExtra: payload.foulsExtra ?? 0,
        foulsC1Opponent: payload.foulsC1Opponent ?? 0,
        foulsC2Opponent: payload.foulsC2Opponent ?? 0,
        foulsC3Opponent: payload.foulsC3Opponent ?? 0,
        foulsC4Opponent: payload.foulsC4Opponent ?? 0,
        foulsExtraOpponent: payload.foulsExtraOpponent ?? 0,
        cloudId: null,
        version: null,
        syncedAt: null,
      })
      .returning();

    await syncQueueRepository.enqueue({
      ownerUserId: auth.userId,
      entityType: "game",
      operation: "create",
      localId: inserted.id,
      payload: { ...payload },
    });
    await useSyncStore.getState().refreshCounts(auth.userId);
    return inserted;
  },

  async updateGame(
    localId: number,
    payload: GamePayload,
    auth: SyncAuthContext,
  ) {
    const existingRows = await db
      .select()
      .from(games)
      .where(eq(games.id, localId));
    const existing = existingRows[0];
    if (!existing) {
      throw new Error(`Game ${localId} not found locally`);
    }

    const teamCloudId = await resolveTeamCloudId(payload.teamId);
    if (existing.cloudId && teamCloudId) {
      try {
        const dto = await remoteApiClient.updateGame(
          auth.token,
          existing.cloudId,
          { ...payload, teamId: teamCloudId },
          existing.version ?? undefined,
        );
        useSyncStore.getState().setReachability("online");
        return upsertGameFromCloud(dto, payload.teamId);
      } catch (error) {
        if (!isConnectivityError(error)) {
          throw error;
        }
        updateReachabilityFromError(error);
      }
    }

    const [updated] = await db
      .update(games)
      .set({
        teamId: payload.teamId,
        opponent: payload.opponent,
        round: payload.round,
        date: payload.date,
        status: payload.status ?? existing.status,
        resultC1: payload.resultC1 ?? existing.resultC1,
        resultC2: payload.resultC2 ?? existing.resultC2,
        resultC3: payload.resultC3 ?? existing.resultC3,
        resultC4: payload.resultC4 ?? existing.resultC4,
        resultExtra: payload.resultExtra ?? existing.resultExtra,
        resultC1Opponent: payload.resultC1Opponent ?? existing.resultC1Opponent,
        resultC2Opponent: payload.resultC2Opponent ?? existing.resultC2Opponent,
        resultC3Opponent: payload.resultC3Opponent ?? existing.resultC3Opponent,
        resultC4Opponent: payload.resultC4Opponent ?? existing.resultC4Opponent,
        resultExtraOpponent:
          payload.resultExtraOpponent ?? existing.resultExtraOpponent,
        foulsC1: payload.foulsC1 ?? existing.foulsC1,
        foulsC2: payload.foulsC2 ?? existing.foulsC2,
        foulsC3: payload.foulsC3 ?? existing.foulsC3,
        foulsC4: payload.foulsC4 ?? existing.foulsC4,
        foulsExtra: payload.foulsExtra ?? existing.foulsExtra,
        foulsC1Opponent: payload.foulsC1Opponent ?? existing.foulsC1Opponent,
        foulsC2Opponent: payload.foulsC2Opponent ?? existing.foulsC2Opponent,
        foulsC3Opponent: payload.foulsC3Opponent ?? existing.foulsC3Opponent,
        foulsC4Opponent: payload.foulsC4Opponent ?? existing.foulsC4Opponent,
        foulsExtraOpponent:
          payload.foulsExtraOpponent ?? existing.foulsExtraOpponent,
        syncedAt: null,
      })
      .where(eq(games.id, localId))
      .returning();

    await syncQueueRepository.enqueue({
      ownerUserId: auth.userId,
      entityType: "game",
      operation: "update",
      localId,
      cloudId: existing.cloudId ?? null,
      baseVersion: existing.version ?? null,
      payload: { ...payload },
    });
    await useSyncStore.getState().refreshCounts(auth.userId);
    return updated;
  },

  async deleteGame(localId: number, auth: SyncAuthContext): Promise<void> {
    const existingRows = await db
      .select()
      .from(games)
      .where(eq(games.id, localId));
    const existing = existingRows[0];
    if (!existing) return;

    if (existing.cloudId) {
      try {
        await remoteApiClient.deleteGame(auth.token, existing.cloudId);
        useSyncStore.getState().setReachability("online");
        await db.delete(games).where(eq(games.id, localId));
        return;
      } catch (error) {
        if (!isConnectivityError(error)) {
          throw error;
        }
        updateReachabilityFromError(error);
      }
    }

    await db.delete(games).where(eq(games.id, localId));
    await syncQueueRepository.enqueue({
      ownerUserId: auth.userId,
      entityType: "game",
      operation: "delete",
      localId,
      cloudId: existing.cloudId ?? null,
      baseVersion: existing.version ?? null,
    });
    await useSyncStore.getState().refreshCounts(auth.userId);
  },

  async upsertPlayerStat(
    localStatId: number | null,
    payload: PlayerStatsPayload,
    auth: SyncAuthContext,
  ) {
    const gameCloudId = await resolveGameCloudId(payload.gameId);
    const playerCloudId = await resolvePlayerCloudId(payload.playerId);

    const existing = localStatId
      ? (
          await db
            .select()
            .from(playerStats)
            .where(eq(playerStats.id, localStatId))
        )[0]
      : undefined;

    if (gameCloudId && playerCloudId) {
      try {
        if (existing?.cloudId) {
          const dto = await remoteApiClient.updatePlayerStats(
            auth.token,
            existing.cloudId,
            { ...payload, gameId: gameCloudId, playerId: playerCloudId },
            existing.version ?? undefined,
          );
          useSyncStore.getState().setReachability("online");
          return upsertPlayerStatsFromCloud(
            dto,
            payload.gameId,
            payload.playerId,
          );
        }
        const dto = await remoteApiClient.createPlayerStats(auth.token, {
          ...payload,
          gameId: gameCloudId,
          playerId: playerCloudId,
        });
        useSyncStore.getState().setReachability("online");
        return upsertPlayerStatsFromCloud(
          dto,
          payload.gameId,
          payload.playerId,
        );
      } catch (error) {
        if (!isConnectivityError(error)) {
          throw error;
        }
        updateReachabilityFromError(error);
      }
    }

    if (existing) {
      const [updated] = await db
        .update(playerStats)
        .set({
          minutes: payload.minutes ?? existing.minutes,
          seconds: payload.seconds ?? existing.seconds,
          t1a: payload.t1a ?? existing.t1a,
          t1i: payload.t1i ?? existing.t1i,
          t2a: payload.t2a ?? existing.t2a,
          t2i: payload.t2i ?? existing.t2i,
          t3a: payload.t3a ?? existing.t3a,
          t3i: payload.t3i ?? existing.t3i,
          oreb: payload.oreb ?? existing.oreb,
          dreb: payload.dreb ?? existing.dreb,
          asis: payload.asis ?? existing.asis,
          rec: payload.rec ?? existing.rec,
          per: payload.per ?? existing.per,
          falt: payload.falt ?? existing.falt,
          valuation: payload.valuation ?? existing.valuation,
          syncedAt: null,
        })
        .where(eq(playerStats.id, existing.id))
        .returning();
      await syncQueueRepository.enqueue({
        ownerUserId: auth.userId,
        entityType: "player_stat",
        operation: "update",
        localId: existing.id,
        cloudId: existing.cloudId ?? null,
        baseVersion: existing.version ?? null,
        payload: { ...payload },
      });
      await useSyncStore.getState().refreshCounts(auth.userId);
      return updated;
    }

    const [inserted] = await db
      .insert(playerStats)
      .values({
        gameId: payload.gameId,
        playerId: payload.playerId,
        minutes: payload.minutes ?? 0,
        seconds: payload.seconds ?? 0,
        t1a: payload.t1a ?? 0,
        t1i: payload.t1i ?? 0,
        t2a: payload.t2a ?? 0,
        t2i: payload.t2i ?? 0,
        t3a: payload.t3a ?? 0,
        t3i: payload.t3i ?? 0,
        oreb: payload.oreb ?? 0,
        dreb: payload.dreb ?? 0,
        asis: payload.asis ?? 0,
        rec: payload.rec ?? 0,
        per: payload.per ?? 0,
        falt: payload.falt ?? 0,
        valuation: payload.valuation ?? 0,
        cloudId: null,
        version: null,
        syncedAt: null,
      })
      .returning();
    await syncQueueRepository.enqueue({
      ownerUserId: auth.userId,
      entityType: "player_stat",
      operation: "create",
      localId: inserted.id,
      payload: { ...payload },
    });
    await useSyncStore.getState().refreshCounts(auth.userId);
    return inserted;
  },

  async checkPostLoginSync(
    userId: number,
    token: string,
  ): Promise<PostLoginCheckResult> {
    const reachability = await reachabilityService.probe();
    const counts = await syncQueueRepository.getCounts(userId);

    if (counts.pendingCount > 0) {
      return {
        hasPending: true,
        pendingCount: counts.pendingCount,
        conflictCount: counts.conflictCount,
        reachability,
      };
    }

    if (reachability === "online") {
      try {
        const snapshot = await remoteApiClient.getSnapshot(token);
        await applySnapshotToLocalCache(snapshot);
      } catch (error) {
        if (isConnectivityError(error)) {
          const fallback =
            error instanceof NetworkOfflineError ? "offline" : "unreachable";
          return {
            hasPending: false,
            pendingCount: 0,
            conflictCount: 0,
            reachability: fallback,
          };
        }
        throw error;
      }
    }

    return {
      hasPending: false,
      pendingCount: 0,
      conflictCount: 0,
      reachability,
    };
  },

  async confirmSyncLocal(
    userId: number,
    token: string,
  ): Promise<SyncBatchResult> {
    const result = await pushQueueItems(userId, token, {
      forceOverwrite: true,
    });
    if (result.failedCount === 0 && result.conflictCount === 0) {
      try {
        const snapshot = await remoteApiClient.getSnapshot(token);
        await applySnapshotToLocalCache(snapshot);
      } catch {
        // Non-fatal: accepted changes are already committed on the server
      }
    }
    return result;
  },

  async confirmDiscardLocal(userId: number, token: string): Promise<void> {
    await syncQueueRepository.clearByUser(userId);
    try {
      const snapshot = await remoteApiClient.getSnapshot(token);
      useSyncStore.getState().setReachability("online");
      await applySnapshotToLocalCache(snapshot);
    } catch (error) {
      if (isConnectivityError(error)) {
        updateReachabilityFromError(error);
      }
    }
    await useSyncStore.getState().refreshCounts(userId);
  },

  async autoSyncPending(
    userId: number,
    token: string,
  ): Promise<SyncBatchResult> {
    const counts = await syncQueueRepository.getCounts(userId);
    if (counts.pendingCount === 0) {
      return {
        syncedCount: 0,
        conflictCount: 0,
        failedCount: 0,
        lastError: null,
      };
    }

    const reachability = await reachabilityService.probe();
    useSyncStore.getState().setReachability(reachability);
    if (reachability !== "online") {
      return {
        syncedCount: 0,
        conflictCount: counts.conflictCount,
        failedCount: counts.pendingCount,
        lastError: null,
      };
    }

    return pushQueueItems(userId, token, { forceOverwrite: false });
  },

  upsertTeamFromCloud,
};
