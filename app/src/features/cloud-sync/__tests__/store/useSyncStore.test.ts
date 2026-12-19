import { useSyncStore } from "../../store/useSyncStore";
import { cloudSyncService } from "../../services/cloudSyncService";
import { syncQueueRepository } from "../../db/syncQueueRepository";

jest.mock("../../services/cloudSyncService");
jest.mock("../../db/syncQueueRepository");

const mockService = cloudSyncService as jest.Mocked<typeof cloudSyncService>;
const mockRepo = syncQueueRepository as jest.Mocked<typeof syncQueueRepository>;

describe("useSyncStore gate state machine", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useSyncStore.getState().resetTransientState();
    mockRepo.getCounts.mockResolvedValue({ pendingCount: 0, conflictCount: 0 });
  });

  it("transitions idle -> checking -> clear when cache is clean", async () => {
    mockService.checkPostLoginSync.mockResolvedValue({
      hasPending: false,
      pendingCount: 0,
      conflictCount: 0,
      reachability: "online",
    });

    await useSyncStore.getState().checkPostLogin(1, "jwt");

    const state = useSyncStore.getState();
    expect(state.gateStatus).toBe("clear");
    expect(state.pendingCount).toBe(0);
  });

  it("transitions idle -> checking -> decision_required when pending rows exist", async () => {
    mockService.checkPostLoginSync.mockResolvedValue({
      hasPending: true,
      pendingCount: 2,
      conflictCount: 0,
      reachability: "online",
    });

    await useSyncStore.getState().checkPostLogin(1, "jwt");

    const state = useSyncStore.getState();
    expect(state.gateStatus).toBe("decision_required");
    expect(state.modalStep).toBe("choose");
    expect(state.pendingCount).toBe(2);
  });

  it("handles modalStep transitions without mutating queue", () => {
    useSyncStore.getState().openDecisionModal();
    expect(useSyncStore.getState().modalStep).toBe("choose");

    useSyncStore.getState().setModalStep("confirm_sync");
    expect(useSyncStore.getState().modalStep).toBe("confirm_sync");

    useSyncStore.getState().setModalStep("choose");
    expect(useSyncStore.getState().modalStep).toBe("choose");

    useSyncStore.getState().setModalStep("confirm_discard");
    expect(useSyncStore.getState().modalStep).toBe("confirm_discard");
  });

  it("keeps gate open with error message on partial sync failure", async () => {
    mockService.confirmSyncLocal.mockResolvedValue({
      syncedCount: 1,
      conflictCount: 0,
      failedCount: 1,
      lastError: "Sin conexión de red",
    });
    mockRepo.getCounts.mockResolvedValue({ pendingCount: 1, conflictCount: 0 });

    await useSyncStore.getState().confirmSyncLocal(1, "jwt");

    const state = useSyncStore.getState();
    expect(state.gateStatus).toBe("decision_required");
    expect(state.pendingCount).toBe(1);
    expect(state.lastError).toBe("Sin conexión de red");
  });

  it("transitions to clear on successful confirmDiscardLocal", async () => {
    useSyncStore.getState().openDecisionModal();
    mockService.confirmDiscardLocal.mockResolvedValue(undefined);

    await useSyncStore.getState().confirmDiscardLocal(1, "jwt");

    expect(useSyncStore.getState().gateStatus).toBe("clear");
    expect(useSyncStore.getState().pendingCount).toBe(0);
  });
});
