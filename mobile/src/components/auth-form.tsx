import { Eye, EyeOff } from "lucide-react-native";
import { useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View, type TextInputProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { color, font, radius } from "~/theme";
import { T } from "./ui";

/** AUTH layout from Figma: large heading, soft grey fields, a dark button pinned to the bottom. */
export function AuthScreen({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: color.page }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 20, paddingTop: insets.top + 56, paddingBottom: insets.bottom + 16 }}>
        <T size={32} weight="bold">{title}</T>
        <T size={16} tone={color.secondary} style={{ marginTop: 8, lineHeight: 22 }}>{subtitle}</T>
        <View style={{ gap: 20, marginTop: 28 }}>{children}</View>
        <View style={{ flex: 1, minHeight: 32 }} />
        <View style={{ gap: 16 }}>{footer}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function Field({ label, hint, password, ...p }: TextInputProps & { label: string; hint?: string; password?: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      <T size={15} weight="medium" tone={color.secondary}>{label}</T>
      <View style={{ justifyContent: "center" }}>
        <TextInput
          placeholderTextColor={color.faint}
          secureTextEntry={password && !show}
          autoCapitalize="none"
          {...p}
          style={{ height: 64, borderRadius: radius.field, backgroundColor: color.hairline, paddingHorizontal: 20, paddingRight: password ? 56 : 20, fontFamily: font.regular, fontSize: 16, color: color.ink }}
        />
        {password ? (
          <Pressable accessibilityLabel={show ? "Hide password" : "Show password"} onPress={() => setShow((s) => !s)} hitSlop={8} style={{ position: "absolute", right: 18 }}>
            {show ? <EyeOff size={20} color={color.secondary} /> : <Eye size={20} color={color.secondary} />}
          </Pressable>
        ) : null}
      </View>
      {hint ? <T size={13} tone={color.faint}>{hint}</T> : null}
    </View>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <View style={{ backgroundColor: "#fdecea", borderRadius: 14, padding: 14 }}>
      <T size={14} tone={color.danger}>{message}</T>
    </View>
  );
}

export function FooterLink({ prompt, action, onPress }: { prompt: string; action: string; onPress: () => void }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "center", gap: 6 }}>
      <T size={14} tone={color.secondary}>{prompt}</T>
      <Pressable onPress={onPress} hitSlop={8}><T size={14} weight="medium">{action}</T></Pressable>
    </View>
  );
}
