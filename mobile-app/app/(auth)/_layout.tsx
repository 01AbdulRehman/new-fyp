import { Redirect, Stack } from "expo-router";
import { AuthLoadingView } from "../../src/auth/AuthLoadingView";
import { useAuth } from "../../src/auth/AuthProvider";

export default function AuthLayout() {
  const { isLoading, token, user } = useAuth();
  if (isLoading || (token && !user)) return <AuthLoadingView />;
  if (token) return <Redirect href={user?.role === "mechanic" ? "/(provider)/dashboard" : "/(user)/home"} />;
  return <Stack screenOptions={{ headerShown: false }} />;
}

