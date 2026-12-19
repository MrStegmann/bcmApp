const mockState: Record<string, any> = {
  reachability: "online",
  pendingCount: 0,
  conflictCount: 0,
  isAutoSyncing: false,
  lastSyncAt: null,
  lastError: null,
  gateStatus: "clear",
  modalStep: "choose",
};

jest.mock("../../store/useSyncStore", () => {
  const hook = (selector: (s: any) => any) => selector(mockState);
  hook.getState = () => mockState;
  hook.setState = (partial: Record<string, any>) => Object.assign(mockState, partial);
  return { useSyncStore: hook };
});

jest.mock("react-native", () => ({
  View: "View",
  Text: "Text",
  ActivityIndicator: "ActivityIndicator",
  Appearance: {
    getColorScheme: () => "dark",
    addChangeListener: () => ({ remove: jest.fn() }),
  },
}));

import React from "react";
import { SyncStatusBanner } from "../../components/SyncStatusBanner";
import { useSyncStore } from "../../store/useSyncStore";

function extractText(node: unknown): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractText).join(" ");
  if (typeof node === "object" && "props" in node) {
    const props = (node as { props?: { children?: unknown } }).props;
    return extractText(props?.children);
  }
  return "";
}

describe("SyncStatusBanner", () => {
  beforeEach(() => {
    useSyncStore.setState({
      reachability: "online",
      pendingCount: 0,
      conflictCount: 0,
      isAutoSyncing: false,
      lastSyncAt: null,
      lastError: null,
      gateStatus: "clear",
      modalStep: "choose",
    });
  });

  const renderBanner = () => (SyncStatusBanner as () => React.ReactElement | null)();

  it("is hidden when online with zero pending changes and not auto-syncing", () => {
    expect(renderBanner()).toBeNull();
  });

  it("shows syncing copy when isAutoSyncing is true", () => {
    useSyncStore.setState({ isAutoSyncing: true, pendingCount: 2 });
    const text = extractText(renderBanner());
    expect(text).toMatch(/Sincronizando cambios/i);
  });

  it("shows offline warning with pending count", () => {
    useSyncStore.setState({ reachability: "offline", pendingCount: 3 });
    const text = extractText(renderBanner());
    expect(text).toMatch(/Sin conexión/i);
    expect(text).toMatch(/3 pendiente/i);
  });

  it("shows unreachable warning with pending count", () => {
    useSyncStore.setState({ reachability: "unreachable", pendingCount: 1 });
    const text = extractText(renderBanner());
    expect(text).toMatch(/Servidor inaccesible/i);
    expect(text).toMatch(/1 pendiente/i);
  });

  it("shows pending count when online with queued changes", () => {
    useSyncStore.setState({ reachability: "online", pendingCount: 4 });
    const text = extractText(renderBanner());
    expect(text).toMatch(/4 cambio\(s\) pendiente\(s\) de sincronizar/i);
  });
});
