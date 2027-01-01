import AsyncStorage from "@react-native-async-storage/async-storage";
import { Alert, Linking } from "react-native";
import { supabase } from "./supabase";

/**
 * Permission to send content to outside AI services (App Store Guideline 5.1.2(i)).
 * Asked once, before the first summary, transcript or photo reading; kept on the account and on the phone;
 * withdrawn in Settings › AI features. Bump VERSION if the services or what's sent changes.
 */
const VERSION = "2027-01-01";
const LOCAL = "scriptr:ai-consent";

export type AiFeature = "summary" | "transcript" | "photo";

const WHAT: Record<AiFeature, string> = {
  summary: "To summarise, Scriptr sends the note's text to Google's Gemini AI (or Cloudflare's AI if Google is busy).",
  transcript: "To write a transcript, Scriptr sends the recording to Cloudflare's AI.",
  photo: "To read your handwriting, Scriptr sends the photo to Google's Gemini AI.",
};

export async function hasAiConsent(): Promise<boolean> {
  const local = await AsyncStorage.getItem(LOCAL).catch(() => null);
  if (local) return local === VERSION;
  const { data } = await supabase.auth.getSession();
  const saved = data.session?.user.user_metadata?.ai_consent === VERSION;
  if (saved) AsyncStorage.setItem(LOCAL, VERSION).catch(() => {});
  return saved;
}

export async function setAiConsent(on: boolean) {
  await AsyncStorage.setItem(LOCAL, on ? VERSION : "off").catch(() => {});
  await supabase.auth.updateUser({ data: { ai_consent: on ? VERSION : null, ai_consent_at: on ? new Date().toISOString() : null } }).catch(() => {});
}

const openPrivacy = () => Linking.openURL(`${process.env.EXPO_PUBLIC_API_URL ?? ""}/privacy`);

/** True if allowed (asks the first time). False if they said no. */
export async function askAiConsent(feature: AiFeature): Promise<boolean> {
  if (await hasAiConsent()) return true;
  return new Promise((resolve) => {
    const ask = () =>
      Alert.alert(
        "Use AI for this?",
        `${WHAT[feature]}\n\nSummaries, transcripts and photo reading all work this way. Google's free AI service may use what's sent to improve its products, and people at Google may read it, so skip these for anything very private. Cloudflare doesn't use it for training.\n\nYou can turn this off in Settings › AI features.`,
        [
          { text: "Not now", style: "cancel", onPress: () => resolve(false) },
          { text: "Privacy Policy", onPress: () => { openPrivacy(); setTimeout(ask, 600); } },
          { text: "Allow", style: "default", onPress: () => { setAiConsent(true); resolve(true); } },
        ],
        { cancelable: true, onDismiss: () => resolve(false) },
      );
    ask();
  });
}
