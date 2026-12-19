import "./index.css";
import { useEffect, useState } from "react";
import { View, StyleSheet, ActivityIndicator, LogBox } from "react-native";
import ClubManage from "./src/page/ClubManage";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { initDatabase } from "./src/db";
import { useNotificationLifecycle } from "./src/features/notifications/hooks/useNotificationLifecycle";
import { useAuthLifecycle, LoginView, useAuthStore } from "./src/features/auth";
import {
  SyncDecisionModal,
  useCloudSyncLifecycle,
  useSyncStore,
} from "./src/features/cloud-sync";

// Ignore third-party library registration of deprecated React Native SafeAreaView (e.g. react-native-css-interop)
LogBox.ignoreAllLogs(true);

export default function App() {
  useNotificationLifecycle();
  useAuthLifecycle();

  const authStatus = useAuthStore((state) => state.status);
  const authUser = useAuthStore((state) => state.user);
  const authToken = useAuthStore((state) => state.token);
  const gateStatus = useSyncStore((state) => state.gateStatus);
  const checkPostLogin = useSyncStore((state) => state.checkPostLogin);
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useCloudSyncLifecycle({
    userId: authUser?.id ?? null,
    token: authToken,
    isAuthenticated: authStatus === "authenticated",
  });

  useEffect(() => {
    if (
      authStatus === "authenticated" &&
      authUser?.id &&
      authToken &&
      gateStatus === "idle"
    ) {
      void checkPostLogin(authUser.id, authToken);
    }
  }, [authStatus, authUser?.id, authToken, gateStatus, checkPostLogin]);

  useEffect(() => {
    async function prepare() {
      try {
        initDatabase();
        await useAuthStore.getState().checkSession();
        setIsReady(true);
      } catch (err: any) {
        console.error("Database initialization error:", err);
        setError(err.message || "Failed to initialize database");
        useAuthStore.setState({ status: "unauthenticated" });
        setIsReady(true); // Allow UI render even on error fallback
      }
    }
    prepare();
  }, []);

  if (!isReady || authStatus === "checking" || authStatus === "idle") {
    return (
      <SafeAreaProvider>
        <View style={styles.container}>
          <ActivityIndicator size="large" color="#F97316" />
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <View className="flex-1 bg-surface" style={styles.container}>
        {authStatus === "authenticated" ? (
          <>
            <ClubManage />
            {authUser?.id && authToken && (
              <SyncDecisionModal userId={authUser.id} token={authToken} />
            )}
          </>
        ) : (
          <LoginView />
        )}
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0B1326",
  },
});
