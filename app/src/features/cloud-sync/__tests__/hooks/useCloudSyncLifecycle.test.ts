const mockRunAutoSync = jest.fn().mockResolvedValue(undefined);
const mockState: Record<string, any> = {
  reachability: "offline",
  gateStatus: "clear",
  pendingCount: 2,
  conflictCount: 0,
  isAutoSyncing: false,
  lastSyncAt: null,
  lastError: null,
  modalStep: "choose",
  runAutoSync: mockRunAutoSync,
};

jest.mock("../../store/useSyncStore", () => {
  const hook = (selector: (s: any) => any) => selector(mockState);
  hook.getState = () => mockState;
  hook.setState = (partial: Record<string, any>) => Object.assign(mockState, partial);
  return { useSyncStore: hook };
});

jest.mock("react-native", () => ({
  AppState: {
    addEventListener: jest.fn(),
  },
}));

import React from "react";
import { AppState } from "react-native";
import {
  AUTO_SYNC_INTERVAL_MS,
  useCloudSyncLifecycle,
} from "../../hooks/useCloudSyncLifecycle";
import { useSyncStore } from "../../store/useSyncStore";

describe("useCloudSyncLifecycle", () => {
  const runAutoSyncMock = jest.fn().mockResolvedValue(undefined);
  let appStateCallback: ((state: string) => void) | null = null;
  let addEventListenerSpy: jest.SpyInstance;
  let useEffectSpy: jest.SpyInstance;
  let cleanupFn: (() => void) | void;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    appStateCallback = null;
    cleanupFn = undefined;

    addEventListenerSpy = jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((_event, handler) => {
        appStateCallback = handler as (state: string) => void;
        return { remove: jest.fn() } as any;
      });

    useEffectSpy = jest
      .spyOn(React, "useEffect")
      .mockImplementation((effect) => {
        cleanupFn = effect();
      });

    useSyncStore.setState({
      reachability: "offline",
      gateStatus: "clear",
      pendingCount: 2,
      conflictCount: 0,
      isAutoSyncing: false,
      lastSyncAt: null,
      lastError: null,
      modalStep: "choose",
      runAutoSync: runAutoSyncMock,
    });
  });

  afterEach(() => {
    if (typeof cleanupFn === "function") cleanupFn();
    useEffectSpy.mockRestore();
    addEventListenerSpy.mockRestore();
    jest.useRealTimers();
  });

  it("triggers periodic auto-sync every 5s while authenticated with pending rows", () => {
    useCloudSyncLifecycle({ userId: 1, token: "jwt", isAuthenticated: true });

    jest.advanceTimersByTime(AUTO_SYNC_INTERVAL_MS);
    expect(runAutoSyncMock).toHaveBeenCalledWith(1, "jwt");
  });

  it("triggers auto-sync when AppState returns to active", () => {
    useCloudSyncLifecycle({ userId: 1, token: "jwt", isAuthenticated: true });

    appStateCallback?.("active");
    expect(runAutoSyncMock).toHaveBeenCalledWith(1, "jwt");
  });

  it("does not poll when conflicts exist or queue is empty", () => {
    useSyncStore.setState({ pendingCount: 2, conflictCount: 1 });
    useCloudSyncLifecycle({ userId: 1, token: "jwt", isAuthenticated: true });

    jest.advanceTimersByTime(AUTO_SYNC_INTERVAL_MS * 2);
    appStateCallback?.("active");
    expect(runAutoSyncMock).not.toHaveBeenCalled();
  });
});
