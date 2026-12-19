import React from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { useSyncStore } from "../store/useSyncStore";

export const SyncStatusBanner: React.FC = () => {
  const reachability = useSyncStore((state) => state.reachability);
  const pendingCount = useSyncStore((state) => state.pendingCount);
  const isAutoSyncing = useSyncStore((state) => state.isAutoSyncing);

  if (reachability === "online" && pendingCount === 0 && !isAutoSyncing) {
    return null;
  }

  let message = "";
  let containerClass = "bg-amber-500/20 border-amber-500/40";
  let textClass = "text-amber-200";

  if (isAutoSyncing) {
    message = "Sincronizando cambios...";
    containerClass = "bg-sky-500/20 border-sky-500/40";
    textClass = "text-sky-200";
  } else if (reachability === "offline") {
    message = `Sin conexión — guardando en local (${pendingCount} pendiente(s))`;
  } else if (reachability === "unreachable") {
    message = `Servidor inaccesible — guardando en local (${pendingCount} pendiente(s))`;
  } else {
    message = `${pendingCount} cambio(s) pendiente(s) de sincronizar`;
    containerClass = "bg-slate-700/80 border-slate-600";
    textClass = "text-slate-200";
  }

  return (
    <View
      testID="sync-status-banner"
      className={`mx-4 mt-2 mb-1 flex-row items-center justify-center rounded-lg border px-3 py-2 ${containerClass}`}
    >
      {isAutoSyncing && (
        <ActivityIndicator size="small" color="#bae6fd" className="mr-2" />
      )}
      <Text className={`text-xs font-medium ${textClass}`}>{message}</Text>
    </View>
  );
};
