const mockState: Record<string, any> = {
  reachability: "online",
  gateStatus: "decision_required",
  pendingCount: 2,
  conflictCount: 1,
  isAutoSyncing: false,
  lastSyncAt: null,
  lastError: null,
  modalStep: "choose",
  setModalStep: (step: string) => {
    mockState.modalStep = step;
    mockState.lastError = null;
  },
  confirmSyncLocal: jest.fn(),
  confirmDiscardLocal: jest.fn(),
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
  Modal: "Modal",
  TouchableOpacity: "TouchableOpacity",
  ActivityIndicator: "ActivityIndicator",
  Appearance: {
    getColorScheme: () => "dark",
    addChangeListener: () => ({ remove: jest.fn() }),
  },
}));

import React from "react";
import { SyncDecisionModal } from "../../components/SyncDecisionModal";
import { useSyncStore } from "../../store/useSyncStore";

function extractText(node: unknown): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractText).join("").replace(/\s+/g, " ").trim();
  if (typeof node === "object" && "props" in node) {
    const props = (node as { props?: { children?: unknown } }).props;
    return extractText(props?.children);
  }
  return "";
}

function findByTestId(
  node: unknown,
  testID: string,
): { props: Record<string, any> } | null {
  if (node == null || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findByTestId(child, testID);
      if (found) return found;
    }
    return null;
  }
  const el = node as { props?: Record<string, any> };
  if (el.props?.testID === testID) return el as { props: Record<string, any> };
  return findByTestId(el.props?.children, testID);
}

describe("SyncDecisionModal", () => {
  beforeEach(() => {
    useSyncStore.setState({
      reachability: "online",
      gateStatus: "decision_required",
      pendingCount: 2,
      conflictCount: 1,
      isAutoSyncing: false,
      lastSyncAt: null,
      lastError: null,
      modalStep: "choose",
    });
  });

  const renderModal = () =>
    (SyncDecisionModal as (p: { userId: number; token: string }) => React.ReactElement | null)({
      userId: 1,
      token: "jwt",
    });

  it("returns null when gateStatus is clear", () => {
    useSyncStore.setState({ gateStatus: "clear" });
    expect(renderModal()).toBeNull();
  });

  it("renders initial choice with pending and conflict counts", () => {
    const tree = renderModal();
    const text = extractText(tree);
    expect(text).toMatch(/Datos locales sin sincronizar/i);
    expect(text).toMatch(/2 cambio\(s\) pendiente\(s\)/i);
    expect(text).toMatch(/1 conflicto\(s\) con la nube/i);
    expect(tree?.props.onRequestClose).toBeDefined();
  });

  it("navigates to confirm_sync with mandatory consequences copy and back button", () => {
    const tree = renderModal();
    const syncBtn = findByTestId(tree, "sync-choice-sync");
    expect(syncBtn).not.toBeNull();
    syncBtn?.props.onPress();

    const confirmTree = renderModal();
    const confirmText = extractText(confirmTree);
    expect(confirmText).toMatch(/¿Estás seguro de sincronizar\?/i);
    expect(confirmText).toMatch(/sobrescribirán las versiones existentes/i);

    const backBtn = findByTestId(confirmTree, "sync-back-button");
    backBtn?.props.onPress();
    expect(useSyncStore.getState().modalStep).toBe("choose");
  });

  it("navigates to confirm_discard with mandatory irreversible consequences copy and back button", () => {
    const tree = renderModal();
    const discardBtn = findByTestId(tree, "sync-choice-discard");
    expect(discardBtn).not.toBeNull();
    discardBtn?.props.onPress();

    const confirmTree = renderModal();
    const confirmText = extractText(confirmTree);
    expect(confirmText).toMatch(/¿Estás seguro de descartar\?/i);
    expect(confirmText).toMatch(/permanente e irreversible/i);

    const backBtn = findByTestId(confirmTree, "sync-back-button");
    backBtn?.props.onPress();
    expect(useSyncStore.getState().modalStep).toBe("choose");
  });

  it("renders partial failure error banner when lastError is set", () => {
    useSyncStore.setState({ lastError: "1 cambio no pudo sincronizarse" });
    const tree = renderModal();
    expect(findByTestId(tree, "sync-decision-error")).not.toBeNull();
    expect(extractText(tree)).toMatch(/1 cambio no pudo sincronizarse/i);
  });
});
