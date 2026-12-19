import { create } from "zustand";
import { syncQueueRepository } from "../db/syncQueueRepository";
import {
  ReachabilityStatus,
  SyncGateStatus,
  SyncModalStep,
} from "../types";

export interface SyncStoreState {
  reachability: ReachabilityStatus;
  gateStatus: SyncGateStatus;
  pendingCount: number;
  conflictCount: number;
  isAutoSyncing: boolean;
  lastSyncAt: string | null;
  lastError: string | null;
  modalStep: SyncModalStep;

  setReachability: (status: ReachabilityStatus) => void;
  setModalStep: (step: SyncModalStep) => void;
  openDecisionModal: () => void;
  resetTransientState: () => void;
  refreshCounts: (userId: number) => Promise<void>;
  checkPostLogin: (userId: number, token: string) => Promise<void>;
  confirmSyncLocal: (userId: number, token: string) => Promise<void>;
  confirmDiscardLocal: (userId: number, token: string) => Promise<void>;
  runAutoSync: (userId: number, token: string) => Promise<void>;
}

// Lazy require avoids circular dependency between cloudSyncService <-> useSyncStore
// while remaining compatible with both Metro and Jest CommonJS runtimes
function getSyncService(): typeof import("../services/cloudSyncService").cloudSyncService {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("../services/cloudSyncService").cloudSyncService;
}

export const useSyncStore = create<SyncStoreState>((set, get) => ({
  reachability: "online",
  gateStatus: "idle",
  pendingCount: 0,
  conflictCount: 0,
  isAutoSyncing: false,
  lastSyncAt: null,
  lastError: null,
  modalStep: "choose",

  setReachability: (status) => set({ reachability: status }),

  setModalStep: (step) => set({ modalStep: step, lastError: null }),

  openDecisionModal: () =>
    set({
      gateStatus: "decision_required",
      modalStep: "choose",
    }),

  resetTransientState: () =>
    set({
      gateStatus: "idle",
      pendingCount: 0,
      conflictCount: 0,
      isAutoSyncing: false,
      lastError: null,
      modalStep: "choose",
    }),

  refreshCounts: async (userId: number) => {
    const counts = await syncQueueRepository.getCounts(userId);
    set({
      pendingCount: counts.pendingCount,
      conflictCount: counts.conflictCount,
    });
  },

  checkPostLogin: async (userId: number, token: string) => {
    set({ gateStatus: "checking", lastError: null, modalStep: "choose" });
    try {
      const service = getSyncService();
      const result = await service.checkPostLoginSync(userId, token);
      set({
        reachability: result.reachability,
        pendingCount: result.pendingCount,
        conflictCount: result.conflictCount,
        gateStatus: result.hasPending ? "decision_required" : "clear",
        modalStep: "choose",
        lastSyncAt: result.hasPending
          ? get().lastSyncAt
          : new Date().toISOString(),
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "No se pudo comprobar el estado de sincronización.";
      const counts = await syncQueueRepository.getCounts(userId);
      set({
        pendingCount: counts.pendingCount,
        conflictCount: counts.conflictCount,
        gateStatus: counts.pendingCount > 0 ? "decision_required" : "clear",
        lastError: message,
      });
    }
  },

  confirmSyncLocal: async (userId: number, token: string) => {
    set({ gateStatus: "syncing", lastError: null });
    try {
      const service = getSyncService();
      const result = await service.confirmSyncLocal(userId, token);
      const counts = await syncQueueRepository.getCounts(userId);

      if (counts.pendingCount === 0) {
        set({
          gateStatus: "clear",
          pendingCount: 0,
          conflictCount: 0,
          reachability: "online",
          modalStep: "choose",
          lastSyncAt: new Date().toISOString(),
          lastError: null,
        });
      } else {
        set({
          gateStatus: "decision_required",
          pendingCount: counts.pendingCount,
          conflictCount: counts.conflictCount,
          lastError:
            result.lastError ??
            `${result.failedCount} cambio(s) no pudieron sincronizarse. Inténtalo de nuevo.`,
        });
      }
    } catch (error) {
      const counts = await syncQueueRepository.getCounts(userId);
      const message =
        error instanceof Error
          ? error.message
          : "No se pudieron sincronizar los cambios locales.";
      set({
        gateStatus: "decision_required",
        pendingCount: counts.pendingCount,
        conflictCount: counts.conflictCount,
        lastError: message,
      });
    }
  },

  confirmDiscardLocal: async (userId: number, token: string) => {
    set({ gateStatus: "discarding", lastError: null });
    try {
      const service = getSyncService();
      await service.confirmDiscardLocal(userId, token);
      set({
        gateStatus: "clear",
        pendingCount: 0,
        conflictCount: 0,
        modalStep: "choose",
        lastSyncAt: new Date().toISOString(),
        lastError: null,
      });
    } catch (error) {
      const counts = await syncQueueRepository.getCounts(userId);
      const message =
        error instanceof Error
          ? error.message
          : "No se pudieron descartar los cambios locales.";
      set({
        gateStatus: "decision_required",
        pendingCount: counts.pendingCount,
        conflictCount: counts.conflictCount,
        lastError: message,
      });
    }
  },

  runAutoSync: async (userId: number, token: string) => {
    if (get().isAutoSyncing) {
      return;
    }
    set({ isAutoSyncing: true });
    try {
      const service = getSyncService();
      const result = await service.autoSyncPending(userId, token);
      const counts = await syncQueueRepository.getCounts(userId);

      set({
        isAutoSyncing: false,
        pendingCount: counts.pendingCount,
        conflictCount: counts.conflictCount,
        lastSyncAt:
          result.syncedCount > 0 ? new Date().toISOString() : get().lastSyncAt,
        lastError: result.lastError,
        gateStatus:
          counts.conflictCount > 0 ? "decision_required" : get().gateStatus,
        modalStep: counts.conflictCount > 0 ? "choose" : get().modalStep,
      });
    } catch {
      set({ isAutoSyncing: false });
    }
  },
}));
