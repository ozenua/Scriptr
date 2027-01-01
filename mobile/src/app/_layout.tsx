import { RethinkSans_400Regular, RethinkSans_500Medium, RethinkSans_600SemiBold, RethinkSans_700Bold, useFonts } from "@expo-google-fonts/rethink-sans";
import { Stack, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TermsGate } from "~/components/legal";
import { AuthProvider, useAuth } from "~/lib/auth";
import { color } from "~/theme";

SplashScreen.preventAutoHideAsync().catch(() => {});

/** Sends signed-out people to sign in, and signed-in people past it. */
function Gate() {
  const { session, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  useEffect(() => {
    if (loading) return;
    const inAuth = segments[0] === "(auth)";
    // The reset screen signs in from the email link, then stays until the new password is saved.
    if ((segments as string[])[1] === "reset") return;
    if (!session && !inAuth) router.replace("/sign-in");
    else if (session && inAuth) router.replace("/");
  }, [session, loading, segments, router]);
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.page } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="(auth)" options={{ animation: "fade" }} />
      <Stack.Screen name="note/[id]" />
      <Stack.Screen name="series/[id]/index" />
      <Stack.Screen name="series/[id]/add" />
      <Stack.Screen name="search" options={{ animation: "fade" }} />
      <Stack.Screen name="trash" />
      <Stack.Screen name="notifications" />
      <Stack.Screen name="profile/index" />
      <Stack.Screen name="profile/edit" />
      <Stack.Screen name="find-friends" />
      <Stack.Screen name="badges/index" />
      <Stack.Screen name="badges/[id]" />
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ RethinkSans_400Regular, RethinkSans_500Medium, RethinkSans_600SemiBold, RethinkSans_700Bold });
  useEffect(() => {
    if (fontsLoaded) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded]);
  if (!fontsLoaded) return null;
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <Gate />
        <TermsGate />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
