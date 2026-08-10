import { Redirect, Stack } from "expo-router";
import { AuthLoadingView } from "../../src/auth/AuthLoadingView";
import { useAuth } from "../../src/auth/AuthProvider";

export default function AppLayout() {
  const { isLoading, token, user } = useAuth();
  if (isLoading || (token && !user)) return <AuthLoadingView />;
  if (!token) return <Redirect href="/(auth)/welcome" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}

