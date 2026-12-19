import { create } from "zustand";
import { db, players } from "../db";
import { Player, NewPlayer } from "../types/database";
import { eq } from "drizzle-orm";
import { useAuthStore } from "../features/auth/store/useAuthStore";
import { cloudSyncService, SyncAuthContext } from "../features/cloud-sync/services/cloudSyncService";

function getSyncAuth(): SyncAuthContext | null {
  const { status, token, user } = useAuthStore.getState();
  if (status === "authenticated" && token && user?.id) {
    return { userId: user.id, token };
  }
  return null;
}

export interface PlayerStoreState {
  playersList: Player[];
  players: Player[];
  selectedPlayer: Player | null;
  isLoading: boolean;
  error: string | null;

  setSelectedPlayer: (player: Player | null) => void;
  fetchPlayers: (teamId: number) => Promise<Player[]>;
  createPlayer: (playerData: NewPlayer) => Promise<Player | null>;
  updatePlayer: (playerId: number, data: Partial<NewPlayer>) => Promise<boolean>;
  deletePlayer: (playerId: number) => Promise<boolean>;
}

export const usePlayerStore = create<PlayerStoreState>((set, get) => ({
  playersList: [],
  players: [],
  selectedPlayer: null,
  isLoading: false,
  error: null,

  setSelectedPlayer: (player: Player | null) => set({ selectedPlayer: player }),

  fetchPlayers: async (teamId: number) => {
    set({ isLoading: true, error: null });
    try {
      const result = await db.select().from(players).where(eq(players.teamId, teamId));
      set({ playersList: result, players: result, isLoading: false });
      return result;
    } catch (err: any) {
      set({ error: err.message || "Failed to fetch players", isLoading: false });
      return [];
    }
  },

  createPlayer: async (playerData: NewPlayer) => {
    set({ isLoading: true, error: null });
    try {
      const auth = getSyncAuth();
      const newPlayer = auth
        ? await cloudSyncService.createPlayer(
            {
              teamId: playerData.teamId,
              firstName: playerData.firstName,
              lastName: playerData.lastName,
              number: playerData.number,
              jerseyName: playerData.jerseyName ?? null,
            },
            auth,
          )
        : (await db.insert(players).values(playerData).returning())[0];
      const updated = [...get().playersList, newPlayer];
      set({ playersList: updated, players: updated, isLoading: false });
      return newPlayer;
    } catch (err: any) {
      set({ error: err.message || "Failed to create player", isLoading: false });
      return null;
    }
  },

  updatePlayer: async (playerId: number, data: Partial<NewPlayer>) => {
    set({ isLoading: true, error: null });
    try {
      const auth = getSyncAuth();
      const existing = get().playersList.find((p) => p.id === playerId);
      if (auth && existing) {
        await cloudSyncService.updatePlayer(
          playerId,
          {
            teamId: data.teamId ?? existing.teamId,
            firstName: data.firstName ?? existing.firstName,
            lastName: data.lastName ?? existing.lastName,
            number: data.number ?? existing.number,
            jerseyName:
              data.jerseyName !== undefined
                ? data.jerseyName
                : (existing.jerseyName ?? null),
          },
          auth,
        );
      } else {
        await db.update(players).set(data).where(eq(players.id, playerId));
      }
      const updatedList = get().playersList.map((p) => (p.id === playerId ? { ...p, ...data } : p));
      const currentSelected = get().selectedPlayer;
      set({
        playersList: updatedList,
        players: updatedList,
        selectedPlayer: currentSelected?.id === playerId ? { ...currentSelected, ...data } : currentSelected,
        isLoading: false,
      });
      return true;
    } catch (err: any) {
      set({ error: err.message || "Failed to update player", isLoading: false });
      return false;
    }
  },

  deletePlayer: async (playerId: number) => {
    set({ isLoading: true, error: null });
    try {
      const auth = getSyncAuth();
      if (auth) {
        await cloudSyncService.deletePlayer(playerId, auth);
      } else {
        await db.delete(players).where(eq(players.id, playerId));
      }
      const updatedList = get().playersList.filter((p) => p.id !== playerId);
      set({
        playersList: updatedList,
        players: updatedList,
        selectedPlayer: get().selectedPlayer?.id === playerId ? null : get().selectedPlayer,
        isLoading: false,
      });
      return true;
    } catch (err: any) {
      set({ error: err.message || "Failed to delete player", isLoading: false });
      return false;
    }
  },
}));

export default usePlayerStore;
