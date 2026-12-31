import { ladderFor, progressCaption, whatCounts } from "@/lib/progress/badge-info";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { Check } from "lucide-react-native";
import { Fragment } from "react";
import { Pressable, View } from "react-native";
import { BadgeCoin, GROUP } from "~/components/badge-coin";
import { Screen } from "~/components/screen";
import { BackButton, Card, Empty, Loading, T } from "~/components/ui";
import { loadProgress } from "~/lib/progress";
import { useLoad } from "~/lib/use-load";
import { color } from "~/theme";

const OK = "#1f7a4d";
const longDate = (d: string) => new Date(d + "T00:00:00").toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

/** Figma "YOU / badge": the coin and progress, what counts toward it, and the rest of its ladder. */
export default function BadgeDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error } = useLoad(async () => ({ loaded: await loadProgress() }));
  const p = data?.loaded?.progress;
  const b = p?.badges.find((x) => x.id === id);

  return (
    <Screen tabBar={false}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <BackButton onPress={() => router.back()} />
        <T size={15} weight="medium" tone={color.secondary}>Badges</T>
      </View>

      {error ? <View style={{ marginTop: 20 }}><Empty title="Couldn't load this badge" body={error} /></View> : null}
      {!data && !error ? <Loading /> : null}
      {data && !b && !error ? <View style={{ marginTop: 20 }}><Empty title="Badge not found" /></View> : null}

      {p && b ? (() => {
        const g = GROUP[b.group];
        const earned = !!b.earnedOn;
        const ladder = ladderFor(p.badges, b.id);
        const working = ladder.find((t) => !t.earnedOn);
        const pct = Math.min(1, b.current / b.target);
        return (
          <View style={{ marginTop: 24, gap: 12 }}>
            <Card style={{ alignItems: "center", gap: 14, paddingTop: 32, paddingBottom: 28, paddingHorizontal: 24, borderRadius: 28 }}>
              <BadgeCoin group={b.group} locked={!earned} size={104} />
              <View style={{ backgroundColor: g.soft, borderRadius: 12, paddingHorizontal: 11, paddingVertical: 5 }}>
                <T size={11} weight="semibold" tone={g.ink}>{g.label}</T>
              </View>
              <T size={26} weight="bold" style={{ textAlign: "center" }}>{b.name}</T>
              <T size={16} tone={color.secondary} style={{ textAlign: "center", lineHeight: 24, marginTop: -6 }}>{b.description}.</T>
              <View style={{ alignSelf: "stretch", gap: 8, paddingTop: 6 }} accessible accessibilityLabel={`${b.current} of ${b.target}`}>
                <View style={{ height: 10, borderRadius: 5, backgroundColor: "#ececec", overflow: "hidden" }}>
                  {earned ? (
                    <View style={{ width: "100%", height: 10, borderRadius: 5, backgroundColor: OK }} />
                  ) : (
                    <LinearGradient colors={[color.coralLight, color.coral]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ width: `${pct * 100}%`, height: 10, borderRadius: 5 }} />
                  )}
                </View>
                <View style={{ flexDirection: "row", gap: 12 }}>
                  <T size={13} weight="medium" tone={color.secondary} style={{ flex: 1 }}>{progressCaption(b, p)}</T>
                  <T size={13} weight="semibold" tone={earned ? OK : color.accent}>{earned ? `Earned ${longDate(b.earnedOn!)}` : `${b.target - b.current} to go`}</T>
                </View>
              </View>
            </Card>

            <Card style={{ padding: 20, gap: 12 }}>
              <T size={11} weight="semibold" tone={color.grey}>WHAT COUNTS</T>
              {whatCounts(b.id).map((line) => (
                <View key={line} style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
                  <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color.coral, marginTop: 8 }} />
                  <T size={14} tone="#333333" style={{ flex: 1, lineHeight: 21 }}>{line}</T>
                </View>
              ))}
            </Card>

            <Card style={{ paddingTop: 20, paddingBottom: 6, paddingHorizontal: 20, gap: 4 }}>
              <T size={11} weight="semibold" tone={color.grey}>{ladder.length > 1 ? "THE REST OF THIS LADDER" : "THIS BADGE"}</T>
              {ladder.map((t, i) => {
                const here = t.id === b.id;
                const locked = !t.earnedOn && t.id !== working?.id;
                return (
                  <Fragment key={t.id}>
                    {i ? <View style={{ height: 1, backgroundColor: "#f2f2f2" }} /> : null}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ selected: here }}
                      disabled={here}
                      onPress={() => {
                        Haptics.selectionAsync().catch(() => {});
                        router.replace(`/badges/${t.id}`);
                      }}
                      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, opacity: pressed ? 0.6 : 1 })}
                    >
                      <BadgeCoin group={t.group} locked={!t.earnedOn} size={34} />
                      <View style={{ flex: 1, gap: 2 }}>
                        <T size={15} weight={here ? "semibold" : "medium"} tone={locked ? color.muted : color.text} lines={1}>{t.name}</T>
                        <T size={12} tone={color.muted} lines={1}>{t.description}</T>
                      </View>
                      {t.earnedOn ? (
                        <Check size={18} color={OK} strokeWidth={2.2} accessibilityLabel="Earned" />
                      ) : t.id === working?.id ? (
                        <View style={{ backgroundColor: "#191919", borderRadius: 11, paddingHorizontal: 10, paddingVertical: 4 }}>
                          <T size={11} weight="semibold" tone="#ffffff">{t.current} / {t.target}</T>
                        </View>
                      ) : (
                        <T size={12} weight="medium" tone="#c0c0c0">Locked</T>
                      )}
                    </Pressable>
                  </Fragment>
                );
              })}
            </Card>
            <T size={12} tone={color.muted} style={{ textAlign: "center", lineHeight: 19, marginTop: 4 }}>Badges are private until you join a group. Nobody is ranked by them.</T>
          </View>
        );
      })() : null}
    </Screen>
  );
}
