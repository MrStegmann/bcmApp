import { env } from "../../../core/config/env";
import {
  ApiRequestError,
  NetworkOfflineError,
  NormalizedGameDto,
  NormalizedPlayerDto,
  NormalizedPlayerStatsDto,
  NormalizedTeamDto,
  ServerUnreachableError,
  SyncConflictError,
  SyncSnapshot,
} from "../types";

const REQUEST_TIMEOUT_MS = 10000;

export interface TeamPayload {
  name: string;
  category?: string | null;
}

export interface PlayerPayload {
  teamId: number;
  firstName: string;
  lastName: string;
  number: string;
  jerseyName?: string | null;
}

export interface GamePayload {
  teamId: number;
  opponent: string;
  round: string;
  date: string;
  status?: string;
  resultC1?: number;
  resultC2?: number;
  resultC3?: number;
  resultC4?: number;
  resultExtra?: number;
  resultC1Opponent?: number;
  resultC2Opponent?: number;
  resultC3Opponent?: number;
  resultC4Opponent?: number;
  resultExtraOpponent?: number;
  foulsC1?: number;
  foulsC2?: number;
  foulsC3?: number;
  foulsC4?: number;
  foulsExtra?: number;
  foulsC1Opponent?: number;
  foulsC2Opponent?: number;
  foulsC3Opponent?: number;
  foulsC4Opponent?: number;
  foulsExtraOpponent?: number;
}

export interface PlayerStatsPayload {
  gameId: number;
  playerId: number;
  minutes?: number;
  seconds?: number;
  t1a?: number;
  t1i?: number;
  t2a?: number;
  t2i?: number;
  t3a?: number;
  t3i?: number;
  oreb?: number;
  dreb?: number;
  asis?: number;
  rec?: number;
  per?: number;
  falt?: number;
  valuation?: number;
}

type RawRecord = Record<string, unknown>;

function toNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function toStringOrFallback(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function toNullableString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function normalizeTeam(raw: RawRecord): NormalizedTeamDto {
  const now = new Date().toISOString();
  const createdAt = toStringOrFallback(raw.createdAt ?? raw.created_at, now);
  return {
    id: toNumber(raw.id),
    name: toStringOrFallback(raw.name),
    category: toNullableString(raw.category),
    createdAt,
    updatedAt: toStringOrFallback(raw.updatedAt ?? raw.updated_at, createdAt),
    version: toNumber(raw.version, 1),
  };
}

function normalizePlayer(raw: RawRecord): NormalizedPlayerDto {
  const now = new Date().toISOString();
  const createdAt = toStringOrFallback(raw.createdAt ?? raw.created_at, now);
  return {
    id: toNumber(raw.id),
    teamId: toNumber(raw.teamId ?? raw.team_id),
    firstName: toStringOrFallback(raw.firstName ?? raw.first_name),
    lastName: toStringOrFallback(raw.lastName ?? raw.last_name),
    number: toStringOrFallback(raw.number),
    jerseyName: toNullableString(raw.jerseyName ?? raw.jersey_name),
    createdAt,
    updatedAt: toStringOrFallback(raw.updatedAt ?? raw.updated_at, createdAt),
    version: toNumber(raw.version, 1),
  };
}

function normalizeGame(raw: RawRecord): NormalizedGameDto {
  const now = new Date().toISOString();
  const createdAt = toStringOrFallback(raw.createdAt ?? raw.created_at, now);
  return {
    id: toNumber(raw.id),
    teamId: toNumber(raw.teamId ?? raw.team_id),
    opponent: toStringOrFallback(raw.opponent),
    round: toStringOrFallback(raw.round, "1"),
    date: toStringOrFallback(raw.date),
    status: toStringOrFallback(raw.status, "pending"),
    createdAt,
    updatedAt: toStringOrFallback(raw.updatedAt ?? raw.updated_at, createdAt),
    version: toNumber(raw.version, 1),
    resultC1: toNumber(raw.resultC1 ?? raw.result_c1),
    resultC2: toNumber(raw.resultC2 ?? raw.result_c2),
    resultC3: toNumber(raw.resultC3 ?? raw.result_c3),
    resultC4: toNumber(raw.resultC4 ?? raw.result_c4),
    resultExtra: toNumber(raw.resultExtra ?? raw.result_extra),
    resultC1Opponent: toNumber(raw.resultC1Opponent ?? raw.result_c1_opponent),
    resultC2Opponent: toNumber(raw.resultC2Opponent ?? raw.result_c2_opponent),
    resultC3Opponent: toNumber(raw.resultC3Opponent ?? raw.result_c3_opponent),
    resultC4Opponent: toNumber(raw.resultC4Opponent ?? raw.result_c4_opponent),
    resultExtraOpponent: toNumber(
      raw.resultExtraOpponent ?? raw.result_extra_opponent,
    ),
    foulsC1: toNumber(raw.foulsC1 ?? raw.fouls_c1),
    foulsC2: toNumber(raw.foulsC2 ?? raw.fouls_c2),
    foulsC3: toNumber(raw.foulsC3 ?? raw.fouls_c3),
    foulsC4: toNumber(raw.foulsC4 ?? raw.fouls_c4),
    foulsExtra: toNumber(raw.foulsExtra ?? raw.fouls_extra),
    foulsC1Opponent: toNumber(raw.foulsC1Opponent ?? raw.fouls_c1_opponent),
    foulsC2Opponent: toNumber(raw.foulsC2Opponent ?? raw.fouls_c2_opponent),
    foulsC3Opponent: toNumber(raw.foulsC3Opponent ?? raw.fouls_c3_opponent),
    foulsC4Opponent: toNumber(raw.foulsC4Opponent ?? raw.fouls_c4_opponent),
    foulsExtraOpponent: toNumber(
      raw.foulsExtraOpponent ?? raw.fouls_extra_opponent,
    ),
  };
}

function normalizePlayerStats(raw: RawRecord): NormalizedPlayerStatsDto {
  const now = new Date().toISOString();
  return {
    id: toNumber(raw.id),
    gameId: toNumber(raw.gameId ?? raw.game_id),
    playerId: toNumber(raw.playerId ?? raw.player_id),
    minutes: toNumber(raw.minutes),
    seconds: toNumber(raw.seconds),
    t1a: toNumber(raw.t1a),
    t1i: toNumber(raw.t1i),
    t2a: toNumber(raw.t2a),
    t2i: toNumber(raw.t2i),
    t3a: toNumber(raw.t3a),
    t3i: toNumber(raw.t3i),
    oreb: toNumber(raw.oreb),
    dreb: toNumber(raw.dreb),
    asis: toNumber(raw.asis),
    rec: toNumber(raw.rec),
    per: toNumber(raw.per),
    falt: toNumber(raw.falt),
    valuation: toNumber(raw.valuation),
    updatedAt: toStringOrFallback(raw.updatedAt ?? raw.updated_at, now),
    version: toNumber(raw.version, 1),
  };
}

function toGameRequestBody(payload: GamePayload): Record<string, unknown> {
  return {
    team_id: payload.teamId,
    opponent: payload.opponent,
    round: payload.round,
    date: payload.date,
    status: payload.status ?? "pending",
    result_c1: payload.resultC1 ?? 0,
    result_c2: payload.resultC2 ?? 0,
    result_c3: payload.resultC3 ?? 0,
    result_c4: payload.resultC4 ?? 0,
    result_extra: payload.resultExtra ?? 0,
    result_c1_opponent: payload.resultC1Opponent ?? 0,
    result_c2_opponent: payload.resultC2Opponent ?? 0,
    result_c3_opponent: payload.resultC3Opponent ?? 0,
    result_c4_opponent: payload.resultC4Opponent ?? 0,
    result_extra_opponent: payload.resultExtraOpponent ?? 0,
    fouls_c1: payload.foulsC1 ?? 0,
    fouls_c2: payload.foulsC2 ?? 0,
    fouls_c3: payload.foulsC3 ?? 0,
    fouls_c4: payload.foulsC4 ?? 0,
    fouls_extra: payload.foulsExtra ?? 0,
    fouls_c1_opponent: payload.foulsC1Opponent ?? 0,
    fouls_c2_opponent: payload.foulsC2Opponent ?? 0,
    fouls_c3_opponent: payload.foulsC3Opponent ?? 0,
    fouls_c4_opponent: payload.foulsC4Opponent ?? 0,
    fouls_extra_opponent: payload.foulsExtraOpponent ?? 0,
  };
}

function toPlayerStatsRequestBody(
  payload: PlayerStatsPayload,
): Record<string, unknown> {
  return {
    game_id: payload.gameId,
    player_id: payload.playerId,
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
  };
}

function withExpectedVersion(path: string, expectedVersion?: number | null): string {
  if (typeof expectedVersion === "number" && expectedVersion > 0) {
    return `${path}?expectedVersion=${expectedVersion}`;
  }
  return path;
}

async function requestJson<T>(
  path: string,
  token: string,
  options: RequestInit = {},
  allow404 = false,
): Promise<T> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${env.API_URI}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...(options.headers ?? {}),
      },
      signal: controller.signal,
    });

    if (response.status === 404 && allow404) {
      return undefined as T;
    }

    if (response.status === 204) {
      return undefined as T;
    }

    if (!response.ok) {
      let body: RawRecord | null = null;
      try {
        body = (await response.json()) as RawRecord;
      } catch {
        body = null;
      }

      if (response.status === 409) {
        const detail = toStringOrFallback(
          body?.detail,
          "Conflicto de versión con la nube.",
        );
        const expectedVersion =
          typeof body?.expectedVersion === "number" ? body.expectedVersion : null;
        const currentVersion =
          typeof body?.currentVersion === "number" ? body.currentVersion : null;
        const resourceType =
          typeof body?.resourceType === "string" ? body.resourceType : undefined;
        const resourceId =
          typeof body?.resourceId === "number" ? body.resourceId : undefined;
        throw new SyncConflictError(
          detail,
          expectedVersion,
          currentVersion,
          resourceType,
          resourceId,
        );
      }

      if (response.status >= 500) {
        throw new ServerUnreachableError(
          toStringOrFallback(body?.detail, `Error del servidor (${response.status})`),
        );
      }

      throw new ApiRequestError(
        toStringOrFallback(body?.detail, `Error HTTP ${response.status}`),
        response.status,
      );
    }

    return (await response.json()) as T;
  } catch (error) {
    if (
      error instanceof SyncConflictError ||
      error instanceof ApiRequestError ||
      error instanceof ServerUnreachableError ||
      error instanceof NetworkOfflineError
    ) {
      throw error;
    }
    if (error instanceof TypeError) {
      throw new NetworkOfflineError();
    }
    throw new ServerUnreachableError();
  } finally {
    clearTimeout(timeoutId);
  }
}

export const remoteApiClient = {
  async getSnapshot(token: string): Promise<SyncSnapshot> {
    const raw = await requestJson<RawRecord>("/api/v1/sync/snapshot", token, {
      method: "GET",
    });
    const teamsRaw = Array.isArray(raw.teams) ? (raw.teams as RawRecord[]) : [];
    const playersRaw = Array.isArray(raw.players)
      ? (raw.players as RawRecord[])
      : [];
    const gamesRaw = Array.isArray(raw.games) ? (raw.games as RawRecord[]) : [];
    const statsRaw = Array.isArray(raw.playerStats)
      ? (raw.playerStats as RawRecord[])
      : [];

    return {
      serverTime: toStringOrFallback(raw.serverTime, new Date().toISOString()),
      teams: teamsRaw.map(normalizeTeam),
      players: playersRaw.map(normalizePlayer),
      games: gamesRaw.map(normalizeGame),
      playerStats: statsRaw.map(normalizePlayerStats),
    };
  },

  async getTeams(token: string): Promise<NormalizedTeamDto[]> {
    const raw = await requestJson<RawRecord[]>("/api/v1/teams", token, {
      method: "GET",
    });
    return raw.map(normalizeTeam);
  },

  async createTeam(token: string, payload: TeamPayload): Promise<NormalizedTeamDto> {
    const raw = await requestJson<RawRecord>("/api/v1/teams", token, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return normalizeTeam(raw);
  },

  async updateTeam(
    token: string,
    cloudId: number,
    payload: TeamPayload,
    expectedVersion?: number | null,
  ): Promise<NormalizedTeamDto> {
    const raw = await requestJson<RawRecord>(
      withExpectedVersion(`/api/v1/teams/${cloudId}`, expectedVersion),
      token,
      {
        method: "PUT",
        body: JSON.stringify(payload),
      },
    );
    return normalizeTeam(raw);
  },

  async deleteTeam(token: string, cloudId: number): Promise<void> {
    await requestJson<void>(
      `/api/v1/teams/${cloudId}`,
      token,
      { method: "DELETE" },
      true,
    );
  },

  async getPlayers(token: string, teamId?: number): Promise<NormalizedPlayerDto[]> {
    const path = teamId ? `/api/v1/players?teamId=${teamId}` : "/api/v1/players";
    const raw = await requestJson<RawRecord[]>(path, token, { method: "GET" });
    return raw.map(normalizePlayer);
  },

  async createPlayer(
    token: string,
    payload: PlayerPayload,
  ): Promise<NormalizedPlayerDto> {
    const raw = await requestJson<RawRecord>("/api/v1/players", token, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return normalizePlayer(raw);
  },

  async updatePlayer(
    token: string,
    cloudId: number,
    payload: PlayerPayload,
    expectedVersion?: number | null,
  ): Promise<NormalizedPlayerDto> {
    const raw = await requestJson<RawRecord>(
      withExpectedVersion(`/api/v1/players/${cloudId}`, expectedVersion),
      token,
      {
        method: "PUT",
        body: JSON.stringify(payload),
      },
    );
    return normalizePlayer(raw);
  },

  async deletePlayer(token: string, cloudId: number): Promise<void> {
    await requestJson<void>(
      `/api/v1/players/${cloudId}`,
      token,
      { method: "DELETE" },
      true,
    );
  },

  async getGames(token: string, teamId?: number): Promise<NormalizedGameDto[]> {
    const path = teamId ? `/api/v1/games?teamId=${teamId}` : "/api/v1/games";
    const raw = await requestJson<RawRecord[]>(path, token, { method: "GET" });
    return raw.map(normalizeGame);
  },

  async createGame(token: string, payload: GamePayload): Promise<NormalizedGameDto> {
    const raw = await requestJson<RawRecord>("/api/v1/games", token, {
      method: "POST",
      body: JSON.stringify(toGameRequestBody(payload)),
    });
    return normalizeGame(raw);
  },

  async updateGame(
    token: string,
    cloudId: number,
    payload: GamePayload,
    expectedVersion?: number | null,
  ): Promise<NormalizedGameDto> {
    const raw = await requestJson<RawRecord>(
      withExpectedVersion(`/api/v1/games/${cloudId}`, expectedVersion),
      token,
      {
        method: "PUT",
        body: JSON.stringify(toGameRequestBody(payload)),
      },
    );
    return normalizeGame(raw);
  },

  async deleteGame(token: string, cloudId: number): Promise<void> {
    await requestJson<void>(
      `/api/v1/games/${cloudId}`,
      token,
      { method: "DELETE" },
      true,
    );
  },

  async getPlayerStats(
    token: string,
    filters?: { gameId?: number; playerId?: number },
  ): Promise<NormalizedPlayerStatsDto[]> {
    const params: string[] = [];
    if (filters?.gameId) params.push(`gameId=${filters.gameId}`);
    if (filters?.playerId) params.push(`playerId=${filters.playerId}`);
    const query = params.length > 0 ? `?${params.join("&")}` : "";
    const raw = await requestJson<RawRecord[]>(
      `/api/v1/player-stats${query}`,
      token,
      { method: "GET" },
    );
    return raw.map(normalizePlayerStats);
  },

  async createPlayerStats(
    token: string,
    payload: PlayerStatsPayload,
  ): Promise<NormalizedPlayerStatsDto> {
    const raw = await requestJson<RawRecord>("/api/v1/player-stats", token, {
      method: "POST",
      body: JSON.stringify(toPlayerStatsRequestBody(payload)),
    });
    return normalizePlayerStats(raw);
  },

  async updatePlayerStats(
    token: string,
    cloudId: number,
    payload: PlayerStatsPayload,
    expectedVersion?: number | null,
  ): Promise<NormalizedPlayerStatsDto> {
    const raw = await requestJson<RawRecord>(
      withExpectedVersion(`/api/v1/player-stats/${cloudId}`, expectedVersion),
      token,
      {
        method: "PUT",
        body: JSON.stringify(toPlayerStatsRequestBody(payload)),
      },
    );
    return normalizePlayerStats(raw);
  },

  async deletePlayerStats(token: string, cloudId: number): Promise<void> {
    await requestJson<void>(
      `/api/v1/player-stats/${cloudId}`,
      token,
      { method: "DELETE" },
      true,
    );
  },
};
