import { Redirect, Stack } from "expo-router";
import { AuthLoadingView } from "../../src/auth/AuthLoadingView";
import { useAuth } from "../../src/auth/AuthProvider";

export default function UserLayout() {
  const { isLoading, token, user } = useAuth();
  if (isLoading || (token && !user)) return <AuthLoadingView />;
  if (!token) return <Redirect href="/(auth)/welcome" />;
  if (user?.role === "mechanic") return <Redirect href="/(provider)/dashboard" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
