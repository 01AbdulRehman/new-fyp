import { Redirect, Stack } from "expo-router";
import { AuthLoadingView } from "../../src/auth/AuthLoadingView";
import { useAuth } from "../../src/auth/AuthProvider";

export default function ProviderLayout() {
  const { isLoading, token, user } = useAuth();
  if (isLoading || (token && !user)) return <AuthLoadingView />;
  if (!token) return <Redirect href="/(auth)/welcome" />;
  if (user?.role !== "mechanic") return <Redirect href="/(user)/home" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
