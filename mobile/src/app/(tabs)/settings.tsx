import { router } from "expo-router";
import { ChevronRight, LogOut, Trash2, User } from "lucide-react-native";
import { useState } from "react";
import { Alert, Linking, Pressable, Switch, View } from "react-native";
import { Screen } from "~/components/screen";
import { Card, Divider, T } from "~/components/ui";
import { displayName, initials, signOut, useAuth } from "~/lib/auth";
import { simulateOffline, simulatingOffline } from "~/lib/net";
import { usePending } from "~/lib/offline-notes";
import { color } from "~/theme";

function Row({ icon, label, onPress, tone = color.ink }: { icon: React.ReactNode; label: string; onPress: () => void; tone?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 18, backgroundColor: pressed ? color.sunken : color.surface })}>
      {icon}
      <T size={16} weight="medium" tone={tone} style={{ flex: 1 }}>{label}</T>
      <ChevronRight size={18} color={color.faint} />
    </Pressable>
  );
}

export default function Settings() {
  const { session } = useAuth();
  const pending = usePending();
  const [simOffline, setSimOffline] = useState(simulatingOffline());
  const name = displayName(session);
  const web = process.env.EXPO_PUBLIC_API_URL ?? "";
  return (
    <Screen>
      <T size={28} weight="bold" style={{ marginTop: 12 }}>Settings</T>
      <Card style={{ marginTop: 20, padding: 18, flexDirection: "row", alignItems: "center", gap: 14 }}>
        <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: color.inverse, alignItems: "center", justifyContent: "center" }}>
          <T size={18} weight="semibold" tone={color.onInverse}>{initials(name)}</T>
        </View>
        <View style={{ flex: 1 }}>
          <T size={17} weight="semibold" lines={1}>{name}</T>
          <T size={14} tone={color.secondary} lines={1}>{session?.user.email}</T>
        </View>
      </Card>
      <Card style={{ marginTop: 16 }}>
        <Row icon={<Trash2 size={20} color={color.ink} />} label="Trash" onPress={() => router.push("/trash")} />
        <Divider />
        <Row icon={<User size={20} color={color.ink} />} label="All settings (on the web)" onPress={() => Linking.openURL(`${web}/settings`)} />
        <Divider />
        <Row
          icon={<LogOut size={20} color={color.danger} />}
          label="Sign out"
          tone={color.danger}
          onPress={() =>
            Alert.alert(
              "Sign out?",
              // Signing out forgets this phone's offline copies, including anything not yet synced.
              pending ? `${pending === 1 ? "1 change hasn't" : `${pending} changes haven't`} synced yet. Signing out now deletes ${pending === 1 ? "it" : "them"} from this phone. Go online first to keep ${pending === 1 ? "it" : "them"}.` : undefined,
              [{ text: "Cancel", style: "cancel" }, { text: "Sign out", style: "destructive", onPress: () => signOut() }],
            )}
        />
      </Card>
      {__DEV__ ? (
        // Development builds only: test offline mode without cutting the Mac's network (Expo needs it).
        <Card style={{ marginTop: 16, padding: 18, flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <T size={16} weight="medium">Simulate offline</T>
            <T size={13} tone={color.secondary}>Development only. Requests fail as if there were no connection.</T>
          </View>
          <Switch
            accessibilityLabel="Simulate offline"
            value={simOffline}
            onValueChange={(on) => {
              setSimOffline(on);
              simulateOffline(on);
            }}
          />
        </Card>
      ) : null}
    </Screen>
  );
}
