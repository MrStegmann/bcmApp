import { create } from "zustand";
import { db, games, playerStats } from "../db";
import { Game, NewGame, PlayerStat, NewPlayerStat } from "../types/database";
import { MatchStatus, QuarterKey, InGamePlayer } from "../types/match";
import { parseMatchTimestamp } from "../utils/dateValidation";
import { eq, desc } from "drizzle-orm";
import { useAuthStore } from "../features/auth/store/useAuthStore";
import { cloudSyncService, SyncAuthContext } from "../features/cloud-sync/services/cloudSyncService";

function getSyncAuth(): SyncAuthContext | null {
  const { status, token, user } = useAuthStore.getState();
  if (status === "authenticated" && token && user?.id) {
    return { userId: user.id, token };
  }
  return null;
}

function toGamePayload(game: Partial<NewGame> & { teamId: number; opponent: string; round: string; date: string }) {
  return {
    teamId: game.teamId,
    opponent: game.opponent,
    round: game.round,
    date: game.date,
    status: game.status ?? "pending",
    resultC1: game.resultC1 ?? 0,
    resultC2: game.resultC2 ?? 0,
    resultC3: game.resultC3 ?? 0,
    resultC4: game.resultC4 ?? 0,
    resultExtra: game.resultExtra ?? 0,
    resultC1Opponent: game.resultC1Opponent ?? 0,
    resultC2Opponent: game.resultC2Opponent ?? 0,
    resultC3Opponent: game.resultC3Opponent ?? 0,
    resultC4Opponent: game.resultC4Opponent ?? 0,
    resultExtraOpponent: game.resultExtraOpponent ?? 0,
    foulsC1: game.foulsC1 ?? 0,
    foulsC2: game.foulsC2 ?? 0,
    foulsC3: game.foulsC3 ?? 0,
    foulsC4: game.foulsC4 ?? 0,
    foulsExtra: game.foulsExtra ?? 0,
    foulsC1Opponent: game.foulsC1Opponent ?? 0,
    foulsC2Opponent: game.foulsC2Opponent ?? 0,
    foulsC3Opponent: game.foulsC3Opponent ?? 0,
    foulsC4Opponent: game.foulsC4Opponent ?? 0,
    foulsExtraOpponent: game.foulsExtraOpponent ?? 0,
  };
}

export function calculatePlayerValuation(stat: any): number {
  if (!stat) return 0;
  const t1a = Number(stat.t1a || 0);
  const t1i = Number(stat.t1i || 0);
  const t2a = Number(stat.t2a || 0);
  const t2i = Number(stat.t2i || 0);
  const t3a = Number(stat.t3a || 0);
  const t3i = Number(stat.t3i || 0);
  const oreb = Number(stat.oreb || 0);
  const dreb = Number(stat.dreb || 0);
  const asis = Number(stat.asis || 0);
  const rec = Number(stat.rec || 0);
  const per = Number(stat.per || 0);
  const falt = Number(stat.falt || 0);

  const madeShots = t1a + t2a + t3a;
  const missedT1 = Math.max(0, t1i - t1a);
  const missedT2 = Math.max(0, t2i - t2a);
  const missedT3 = Math.max(0, t3i - t3a);

  return madeShots + oreb + dreb + asis + rec - per - falt - missedT1 - missedT2 - missedT3;
}

export function calculatePlayerPoints(player: Partial<InGamePlayer> | any): number {
  if (!player) return 0;
  const t1a = Number(player.t1a || 0);
  const t2a = Number(player.t2a || 0);
  const t3a = Number(player.t3a || 0);
  return t1a * 1 + t2a * 2 + t3a * 3;
}

export function calculateTotalScore(scores?: Partial<Record<QuarterKey, number>> | any): number {
  if (!scores) return 0;
  const c1 = Number(scores.c1 || scores.resultC1 || scores.result_c1 || 0);
  const c2 = Number(scores.c2 || scores.resultC2 || scores.result_c2 || 0);
  const c3 = Number(scores.c3 || scores.resultC3 || scores.result_c3 || 0);
  const c4 = Number(scores.c4 || scores.resultC4 || scores.result_c4 || 0);
  const extra = Number(scores.extra || scores.resultExtra || scores.result_extra || 0);
  return c1 + c2 + c3 + c4 + extra;
}

export function validateStartingFive(playerIds: number[]): boolean {
  if (!Array.isArray(playerIds) || playerIds.length !== 5) {
    return false;
  }
  const unique = new Set(playerIds);
  return unique.size === 5;
}

export function calculateTimeoutBudget(quarterKey: QuarterKey, extraResetsCount: number = 0): number {
  if (quarterKey === "c1" || quarterKey === "c2") {
    return 2;
  }
  if (quarterKey === "c3" || quarterKey === "c4") {
    return 3;
  }
  if (quarterKey === "extra") {
    return 1 + Math.max(0, extraResetsCount);
  }
  return 2;
}

export function sortGamesByRecency(gamesList: Game[]): Game[] {
  return [...gamesList].sort((a, b) => {
    const timeA = parseMatchTimestamp(a.date)?.getTime();
    const timeB = parseMatchTimestamp(b.date)?.getTime();

    if (timeA !== undefined && timeB !== undefined && !isNaN(timeA) && !isNaN(timeB)) {
      if (timeB !== timeA) {
        return timeB - timeA;
      }
    }

    // Fallback to createdAt
    const createdA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const createdB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return createdB - createdA;
  });
}

export interface GameStoreState {
  gamesList: Game[];
  games: Game[];
  selectedGame: Game | null;
  playerStatsMap: Record<number, PlayerStat>; // playerId -> stat
  isLoading: boolean;
  error: string | null;

  setSelectedGame: (game: Game | null) => void;
  fetchGames: (teamId: number) => Promise<Game[]>;
  createGame: (gameData: NewGame) => Promise<Game | null>;
  updateGame: (gameId: number, gameData: Partial<NewGame>) => Promise<boolean>;
  deleteGame: (gameId: number) => Promise<boolean>;
  fetchGamePlayerStats: (gameId: number) => Promise<Record<number, PlayerStat>>;
  savePlayerStat: (statData: NewPlayerStat) => Promise<boolean>;
  batchSavePlayerStats: (statsList: NewPlayerStat[]) => Promise<boolean>;
  saveQuarterScores: (
    gameId: number,
    clubScores: Record<QuarterKey, number>,
    opponentScores: Record<QuarterKey, number>
  ) => Promise<boolean>;
  startMatch: (gameId: number) => Promise<boolean>;
  finishMatch: (gameId: number, finalScores?: Partial<NewGame>) => Promise<boolean>;
}

export const useGameStore = create<GameStoreState>((set, get) => ({
  gamesList: [],
  games: [],
  selectedGame: null,
  playerStatsMap: {},
  isLoading: false,
  error: null,

  setSelectedGame: (game: Game | null) => set({ selectedGame: game }),

  fetchGames: async (teamId: number) => {
    set({ isLoading: true, error: null });
    try {
      const result = await db.select().from(games).where(eq(games.teamId, teamId));
      const sorted = sortGamesByRecency(result);
      set({ gamesList: sorted, games: sorted, isLoading: false });
      return sorted;
    } catch (err: any) {
      set({ error: err.message || "Failed to fetch games", isLoading: false });
      return [];
    }
  },

  createGame: async (gameData: NewGame) => {
    set({ isLoading: true, error: null });
    try {
      const dataToInsert = {
        status: "pending" as MatchStatus,
        ...gameData,
      };
      const auth = getSyncAuth();
      const newGame = auth
        ? await cloudSyncService.createGame(
            toGamePayload({
              ...dataToInsert,
              round: dataToInsert.round ?? "1",
            }),
            auth,
          )
        : (await db.insert(games).values(dataToInsert).returning())[0];
      const updated = sortGamesByRecency([newGame, ...get().gamesList.filter((g) => g.id !== newGame.id)]);
      set({ gamesList: updated, games: updated, isLoading: false });
      return newGame;
    } catch (err: any) {
      set({ error: err.message || "Failed to create game", isLoading: false });
      return null;
    }
  },

  updateGame: async (gameId: number, gameData: Partial<NewGame>) => {
    set({ isLoading: true, error: null });
    try {
      const auth = getSyncAuth();
      const existing = get().gamesList.find((g) => g.id === gameId);
      if (auth && existing) {
        const merged = { ...existing, ...gameData };
        await cloudSyncService.updateGame(
          gameId,
          toGamePayload({
            teamId: merged.teamId,
            opponent: merged.opponent,
            round: merged.round ?? "1",
            date: merged.date,
            status: merged.status,
            resultC1: merged.resultC1 ?? 0,
            resultC2: merged.resultC2 ?? 0,
            resultC3: merged.resultC3 ?? 0,
            resultC4: merged.resultC4 ?? 0,
            resultExtra: merged.resultExtra ?? 0,
            resultC1Opponent: merged.resultC1Opponent ?? 0,
            resultC2Opponent: merged.resultC2Opponent ?? 0,
            resultC3Opponent: merged.resultC3Opponent ?? 0,
            resultC4Opponent: merged.resultC4Opponent ?? 0,
            resultExtraOpponent: merged.resultExtraOpponent ?? 0,
            foulsC1: merged.foulsC1 ?? 0,
            foulsC2: merged.foulsC2 ?? 0,
            foulsC3: merged.foulsC3 ?? 0,
            foulsC4: merged.foulsC4 ?? 0,
            foulsExtra: merged.foulsExtra ?? 0,
            foulsC1Opponent: merged.foulsC1Opponent ?? 0,
            foulsC2Opponent: merged.foulsC2Opponent ?? 0,
            foulsC3Opponent: merged.foulsC3Opponent ?? 0,
            foulsC4Opponent: merged.foulsC4Opponent ?? 0,
            foulsExtraOpponent: merged.foulsExtraOpponent ?? 0,
          }),
          auth,
        );
      } else {
        await db.update(games).set(gameData).where(eq(games.id, gameId));
      }
      const updated = get().gamesList.map((g) => (g.id === gameId ? { ...g, ...gameData } : g));
      const sorted = sortGamesByRecency(updated);
      set({
        gamesList: sorted,
        games: sorted,
        selectedGame: get().selectedGame?.id === gameId ? { ...get().selectedGame!, ...gameData } : get().selectedGame,
        isLoading: false,
      });
      return true;
    } catch (err: any) {
      set({ error: err.message || "Failed to update game", isLoading: false });
      return false;
    }
  },

  deleteGame: async (gameId: number) => {
    set({ isLoading: true, error: null });
    try {
      const auth = getSyncAuth();
      if (auth) {
        await cloudSyncService.deleteGame(gameId, auth);
      } else {
        await db.delete(games).where(eq(games.id, gameId));
      }
      const updated = get().gamesList.filter((g) => g.id !== gameId);
      set({
        gamesList: updated,
        games: updated,
        selectedGame: get().selectedGame?.id === gameId ? null : get().selectedGame,
        isLoading: false,
      });
      return true;
    } catch (err: any) {
      set({ error: err.message || "Failed to delete game", isLoading: false });
      return false;
    }
  },

  startMatch: async (gameId: number) => {
    return get().updateGame(gameId, { status: "inProgress" });
  },

  finishMatch: async (gameId: number, finalScores?: Partial<NewGame>) => {
    return get().updateGame(gameId, { status: "finished", ...(finalScores || {}) });
  },

  fetchGamePlayerStats: async (gameId: number) => {
    set({ isLoading: true, error: null });
    try {
      const result = await db.select().from(playerStats).where(eq(playerStats.gameId, gameId));
      const statsMap: Record<number, PlayerStat> = {};
      for (const stat of result) {
        statsMap[stat.playerId] = stat;
      }
      set({ playerStatsMap: statsMap, isLoading: false });
      return statsMap;
    } catch (err: any) {
      set({ error: err.message || "Failed to fetch player stats", isLoading: false });
      return {};
    }
  },

  savePlayerStat: async (statData: NewPlayerStat) => {
    set({ isLoading: true, error: null });
    try {
      const val = calculatePlayerValuation(statData);
      const dataWithVal = { ...statData, valuation: val };

      const existing = await db
        .select()
        .from(playerStats)
        .where(eq(playerStats.gameId, statData.gameId));

      const match = existing.find((s) => s.playerId === statData.playerId);
      const auth = getSyncAuth();

      if (auth) {
        await cloudSyncService.upsertPlayerStat(
          match?.id ?? null,
          {
            gameId: dataWithVal.gameId,
            playerId: dataWithVal.playerId,
            minutes: dataWithVal.minutes ?? 0,
            seconds: dataWithVal.seconds ?? 0,
            t1a: dataWithVal.t1a ?? 0,
            t1i: dataWithVal.t1i ?? 0,
            t2a: dataWithVal.t2a ?? 0,
            t2i: dataWithVal.t2i ?? 0,
            t3a: dataWithVal.t3a ?? 0,
            t3i: dataWithVal.t3i ?? 0,
            oreb: dataWithVal.oreb ?? 0,
            dreb: dataWithVal.dreb ?? 0,
            asis: dataWithVal.asis ?? 0,
            rec: dataWithVal.rec ?? 0,
            per: dataWithVal.per ?? 0,
            falt: dataWithVal.falt ?? 0,
            valuation: dataWithVal.valuation ?? 0,
          },
          auth,
        );
      } else if (match) {
        await db
          .update(playerStats)
          .set(dataWithVal)
          .where(eq(playerStats.id, match.id));
      } else {
        await db.insert(playerStats).values(dataWithVal);
      }

      await get().fetchGamePlayerStats(statData.gameId);
      set({ isLoading: false });
      return true;
    } catch (err: any) {
      set({ error: err.message || "Failed to save player stat", isLoading: false });
      return false;
    }
  },

  batchSavePlayerStats: async (statsList: NewPlayerStat[]) => {
    if (!statsList || statsList.length === 0) return true;
    set({ isLoading: true, error: null });
    try {
      const gameId = statsList[0].gameId;
      const existing = await db
        .select()
        .from(playerStats)
        .where(eq(playerStats.gameId, gameId));
      const auth = getSyncAuth();

      for (const stat of statsList) {
        const val = calculatePlayerValuation(stat);
        const dataWithVal = { ...stat, valuation: val };
        const match = existing.find((s) => s.playerId === stat.playerId);

        if (auth) {
          await cloudSyncService.upsertPlayerStat(
            match?.id ?? null,
            {
              gameId: dataWithVal.gameId,
              playerId: dataWithVal.playerId,
              minutes: dataWithVal.minutes ?? 0,
              seconds: dataWithVal.seconds ?? 0,
              t1a: dataWithVal.t1a ?? 0,
              t1i: dataWithVal.t1i ?? 0,
              t2a: dataWithVal.t2a ?? 0,
              t2i: dataWithVal.t2i ?? 0,
              t3a: dataWithVal.t3a ?? 0,
              t3i: dataWithVal.t3i ?? 0,
              oreb: dataWithVal.oreb ?? 0,
              dreb: dataWithVal.dreb ?? 0,
              asis: dataWithVal.asis ?? 0,
              rec: dataWithVal.rec ?? 0,
              per: dataWithVal.per ?? 0,
              falt: dataWithVal.falt ?? 0,
              valuation: dataWithVal.valuation ?? 0,
            },
            auth,
          );
        } else if (match) {
          await db
            .update(playerStats)
            .set(dataWithVal)
            .where(eq(playerStats.id, match.id));
        } else {
          await db.insert(playerStats).values(dataWithVal);
        }
      }

      await get().fetchGamePlayerStats(gameId);
      set({ isLoading: false });
      return true;
    } catch (err: any) {
      set({ error: err.message || "Failed to batch save stats", isLoading: false });
      return false;
    }
  },

  saveQuarterScores: async (
    gameId: number,
    clubScores: Record<QuarterKey, number>,
    opponentScores: Record<QuarterKey, number>
  ) => {
    return get().updateGame(gameId, {
      resultC1: clubScores.c1,
      resultC2: clubScores.c2,
      resultC3: clubScores.c3,
      resultC4: clubScores.c4,
      resultExtra: clubScores.extra,
      resultC1Opponent: opponentScores.c1,
      resultC2Opponent: opponentScores.c2,
      resultC3Opponent: opponentScores.c3,
      resultC4Opponent: opponentScores.c4,
      resultExtraOpponent: opponentScores.extra,
    });
  },
}));

export default useGameStore;
