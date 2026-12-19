import React from "react";
import { ActivityIndicator, Modal, Text, TouchableOpacity, View } from "react-native";
import { useSyncStore } from "../store/useSyncStore";

export interface SyncDecisionModalProps {
  userId: number;
  token: string;
}

export const SyncDecisionModal: React.FC<SyncDecisionModalProps> = ({
  userId,
  token,
}) => {
  const gateStatus = useSyncStore((state) => state.gateStatus);
  const modalStep = useSyncStore((state) => state.modalStep);
  const pendingCount = useSyncStore((state) => state.pendingCount);
  const conflictCount = useSyncStore((state) => state.conflictCount);
  const lastError = useSyncStore((state) => state.lastError);
  const setModalStep = useSyncStore((state) => state.setModalStep);
  const confirmSyncLocal = useSyncStore((state) => state.confirmSyncLocal);
  const confirmDiscardLocal = useSyncStore(
    (state) => state.confirmDiscardLocal,
  );

  const isBusy = gateStatus === "syncing" || gateStatus === "discarding";
  const visible = gateStatus === "decision_required" || isBusy;

  if (!visible) {
    return null;
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => {
        // Intentionally non-dismissible: user must choose and confirm an option
      }}
    >
      <View className="flex-1 items-center justify-center bg-black/75 px-6">
        <View
          testID="sync-decision-modal"
          className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6"
        >
          {lastError && (
            <View
              testID="sync-decision-error"
              className="mb-4 rounded-lg border border-red-500/40 bg-red-500/15 p-3"
            >
              <Text className="text-xs font-medium text-red-200">
                {lastError}
              </Text>
            </View>
          )}

          {modalStep === "choose" && (
            <>
              <Text className="mb-2 text-lg font-bold text-white">
                Datos locales sin sincronizar
              </Text>
              <Text className="mb-4 text-sm leading-5 text-slate-300">
                Se encontraron {pendingCount} cambio(s) pendiente(s) en este
                dispositivo
                {conflictCount > 0
                  ? ` (${conflictCount} conflicto(s) con la nube)`
                  : ""}
                . Elige cómo continuar antes de acceder a tus datos.
              </Text>

              <TouchableOpacity
                testID="sync-choice-sync"
                disabled={isBusy}
                onPress={() => setModalStep("confirm_sync")}
                className="mb-3 items-center rounded-xl bg-sky-600 px-4 py-3"
              >
                <Text className="text-sm font-semibold text-white">
                  Sincronizar datos locales
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                testID="sync-choice-discard"
                disabled={isBusy}
                onPress={() => setModalStep("confirm_discard")}
                className="items-center rounded-xl border border-red-500/50 bg-red-500/15 px-4 py-3"
              >
                <Text className="text-sm font-semibold text-red-200">
                  Descartar datos locales
                </Text>
              </TouchableOpacity>
            </>
          )}

          {modalStep === "confirm_sync" && (
            <>
              <Text className="mb-2 text-lg font-bold text-white">
                ¿Estás seguro de sincronizar?
              </Text>
              <Text className="mb-4 text-sm leading-5 text-slate-300">
                Los cambios locales pendientes se subirán a la nube y
                actualizarán o sobrescribirán las versiones existentes en el
                servidor para los registros afectados.
              </Text>

              <TouchableOpacity
                testID="sync-confirm-sync"
                disabled={isBusy}
                onPress={() => {
                  void confirmSyncLocal(userId, token);
                }}
                className="mb-3 flex-row items-center justify-center rounded-xl bg-sky-600 px-4 py-3"
              >
                {gateStatus === "syncing" && (
                  <ActivityIndicator
                    size="small"
                    color="#ffffff"
                    className="mr-2"
                  />
                )}
                <Text className="text-sm font-semibold text-white">
                  Confirmar sincronización
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                testID="sync-back-button"
                disabled={isBusy}
                onPress={() => setModalStep("choose")}
                className="items-center rounded-xl border border-slate-600 bg-slate-800 px-4 py-3"
              >
                <Text className="text-sm font-semibold text-slate-200">
                  Volver atrás
                </Text>
              </TouchableOpacity>
            </>
          )}

          {modalStep === "confirm_discard" && (
            <>
              <Text className="mb-2 text-lg font-bold text-white">
                ¿Estás seguro de descartar?
              </Text>
              <Text className="mb-4 text-sm leading-5 text-slate-300">
                Los cambios locales sin sincronizar se eliminarán de forma
                permanente e irreversible y serán reemplazados por los datos
                actuales de la nube.
              </Text>

              <TouchableOpacity
                testID="sync-confirm-discard"
                disabled={isBusy}
                onPress={() => {
                  void confirmDiscardLocal(userId, token);
                }}
                className="mb-3 flex-row items-center justify-center rounded-xl bg-red-600 px-4 py-3"
              >
                {gateStatus === "discarding" && (
                  <ActivityIndicator
                    size="small"
                    color="#ffffff"
                    className="mr-2"
                  />
                )}
                <Text className="text-sm font-semibold text-white">
                  Confirmar descarte
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                testID="sync-back-button"
                disabled={isBusy}
                onPress={() => setModalStep("choose")}
                className="items-center rounded-xl border border-slate-600 bg-slate-800 px-4 py-3"
              >
                <Text className="text-sm font-semibold text-slate-200">
                  Volver atrás
                </Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
};
