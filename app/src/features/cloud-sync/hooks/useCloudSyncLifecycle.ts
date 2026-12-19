import { useEffect } from "react";
import { AppState, AppStateStatus } from "react-native";
import { useSyncStore } from "../store/useSyncStore";

export const AUTO_SYNC_INTERVAL_MS = 5000;

export interface UseCloudSyncLifecycleParams {
  userId: number | null;
  token: string | null;
  isAuthenticated: boolean;
}

export function useCloudSyncLifecycle({
  userId,
  token,
  isAuthenticated,
}: UseCloudSyncLifecycleParams): void {
  const pendingCount = useSyncStore((state) => state.pendingCount);
  const conflictCount = useSyncStore((state) => state.conflictCount);
  const gateStatus = useSyncStore((state) => state.gateStatus);
  const runAutoSync = useSyncStore((state) => state.runAutoSync);

  useEffect(() => {
    if (!isAuthenticated || !userId || !token) {
      return;
    }

    const canAutoSync = () =>
      pendingCount > 0 &&
      conflictCount === 0 &&
      gateStatus !== "decision_required" &&
      gateStatus !== "syncing" &&
      gateStatus !== "discarding";

    const handleAppStateChange = (nextState: AppStateStatus) => {
      if (nextState === "active" && canAutoSync()) {
        void runAutoSync(userId, token);
      }
    };

    const subscription = AppState.addEventListener(
      "change",
      handleAppStateChange,
    );

    let intervalId: ReturnType<typeof setInterval> | null = null;
    if (canAutoSync()) {
      intervalId = setInterval(() => {
        void runAutoSync(userId, token);
      }, AUTO_SYNC_INTERVAL_MS);
    }

    return () => {
      subscription.remove();
      if (intervalId) {
        clearInterval(intervalId);
      }
    };
  }, [
    isAuthenticated,
    userId,
    token,
    pendingCount,
    conflictCount,
    gateStatus,
    runAutoSync,
  ]);
}
