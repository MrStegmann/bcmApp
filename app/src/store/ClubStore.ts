import { create } from "zustand";
import { db, teams } from "../db";
import { Team, NewTeam } from "../types/database";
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

export interface ClubStoreState {
  club: Team | null;
  currentTeam: Team | null;
  teamsList: Team[];
  clubs: Team[];
  isLoading: boolean;
  error: string | null;

  setClub: (club: Team | null) => void;
  setCurrentTeam: (team: Team | null) => void;
  fetchTeams: () => Promise<Team[]>;
  selectTeam: (teamId: number) => void;
  createTeam: (teamData: NewTeam) => Promise<Team | null>;
  updateTeam: (teamId: number, teamData: Partial<NewTeam>) => Promise<Team | null>;
  deleteTeam: (teamId: number) => Promise<boolean>;
}

export const useClubStore = create<ClubStoreState>((set, get) => ({
  club: null,
  currentTeam: null,
  teamsList: [],
  clubs: [],
  isLoading: false,
  error: null,

  setClub: (club: Team | null) => set({ club, currentTeam: club }),
  setCurrentTeam: (team: Team | null) => set({ currentTeam: team, club: team }),

  fetchTeams: async () => {
    set({ isLoading: true, error: null });
    try {
      const result = await db.select().from(teams);
      set({ teamsList: result, clubs: result, isLoading: false });
      return result;
    } catch (err: any) {
      set({ error: err.message || "Failed to fetch teams", isLoading: false });
      return [];
    }
  },

  selectTeam: (teamId: number) => {
    const team = get().teamsList.find((t) => t.id === teamId) || null;
    set({ currentTeam: team, club: team });
  },

  createTeam: async (teamData: NewTeam) => {
    set({ isLoading: true, error: null });
    try {
      const auth = getSyncAuth();
      const newTeam = auth
        ? await cloudSyncService.createTeam(
            { name: teamData.name, category: teamData.category ?? null },
            auth,
          )
        : (await db.insert(teams).values(teamData).returning())[0];
      const updatedList = [...get().teamsList, newTeam];
      set({
        teamsList: updatedList,
        clubs: updatedList,
        currentTeam: null,
        club: null,
        isLoading: false,
      });
      return newTeam;
    } catch (err: any) {
      set({ error: err.message || "Failed to create team", isLoading: false });
      return null;
    }
  },

  updateTeam: async (teamId: number, teamData: Partial<NewTeam>) => {
    set({ isLoading: true, error: null });
    try {
      const auth = getSyncAuth();
      const existing = get().teamsList.find((t) => t.id === teamId);
      const updatedTeam = auth
        ? await cloudSyncService.updateTeam(
            teamId,
            {
              name: teamData.name ?? existing?.name ?? "",
              category:
                teamData.category !== undefined
                  ? teamData.category
                  : (existing?.category ?? null),
            },
            auth,
          )
        : (
            await db
              .update(teams)
              .set(teamData)
              .where(eq(teams.id, teamId))
              .returning()
          )[0];
      const updatedList = get().teamsList.map((t) => (t.id === teamId ? updatedTeam : t));
      const isCurrent = get().currentTeam?.id === teamId;
      set({
        teamsList: updatedList,
        clubs: updatedList,
        currentTeam: isCurrent ? updatedTeam : get().currentTeam,
        club: isCurrent ? updatedTeam : get().club,
        isLoading: false,
      });
      return updatedTeam;
    } catch (err: any) {
      set({ error: err.message || "Failed to update team", isLoading: false });
      return null;
    }
  },

  deleteTeam: async (teamId: number) => {
    set({ isLoading: true, error: null });
    try {
      const auth = getSyncAuth();
      if (auth) {
        await cloudSyncService.deleteTeam(teamId, auth);
      } else {
        await db.delete(teams).where(eq(teams.id, teamId));
      }
      const updatedList = get().teamsList.filter((t) => t.id !== teamId);
      set({
        teamsList: updatedList,
        clubs: updatedList,
        currentTeam: null,
        club: null,
        isLoading: false,
      });
      return true;
    } catch (err: any) {
      set({ error: err.message || "Failed to delete team", isLoading: false });
      return false;
    }
  },
}));

export default useClubStore;
