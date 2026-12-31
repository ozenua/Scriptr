import { BADGE_GROUPS, earnedBadges } from "@/lib/progress/compute";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { View } from "react-native";
import { GROUP } from "~/components/badge-coin";
import { BadgeTile } from "~/components/badge-tile";
import { Screen } from "~/components/screen";
import { BackButton, Card, Empty, Loading, T } from "~/components/ui";
import { loadProgress } from "~/lib/progress";
import { useLoad } from "~/lib/use-load";
import { color } from "~/theme";

/** Figma "YOU / badges": a summary card, then every badge in its group as a shield. */
export default function Badges() {
  const { data, error, refreshing, refresh } = useLoad(async () => ({ loaded: await loadProgress() }));
  const badges = data?.loaded?.progress.badges ?? [];
  const earned = earnedBadges(badges).length;

  return (
    <Screen tabBar={false} refreshing={refreshing} onRefresh={refresh}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <BackButton onPress={() => router.back()} />
        <T size={15} weight="medium" tone={color.secondary}>Progress</T>
      </View>
      <T size={28} weight="bold" style={{ marginTop: 20 }}>Badges</T>

      {error ? <View style={{ marginTop: 20 }}><Empty title="Couldn't load your badges" body={error} /></View> : null}
      {!data && !error ? <Loading /> : null}
      {data && !data.loaded ? <View style={{ marginTop: 20 }}><Empty title="Badges are being set up" body="Check back shortly." /></View> : null}

      {badges.length ? (
        <>
          <Card style={{ marginTop: 26, padding: 20, gap: 6 }}>
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
              <T size={30} weight="bold">{earned}</T>
              <T size={15} weight="medium" tone={color.grey}>of {badges.length} earned</T>
            </View>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: "#ececec", overflow: "hidden" }}>
              <LinearGradient colors={[color.coralLight, color.coral]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ width: `${(earned / badges.length) * 100}%`, height: 8, borderRadius: 4 }} />
            </View>
            <T size={12} tone={color.muted}>They mark the habit, not the hours.</T>
          </Card>

          {BADGE_GROUPS.map((g) => {
            const list = badges.filter((b) => b.group === g.id);
            return (
              <View key={g.id} style={{ marginTop: 26 }}>
                <T size={11} weight="semibold" tone={GROUP[g.id].ink}>{g.label.toUpperCase()}</T>
                <T size={13} tone={color.grey} style={{ marginTop: 4 }}>{g.blurb}</T>
                <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 22, marginTop: 16 }}>
                  {list.map((b) => <BadgeTile key={b.id} badge={b} />)}
                  {/* Keep the last row left-aligned. */}
                  {Array.from({ length: (3 - (list.length % 3)) % 3 }, (_, i) => <View key={i} style={{ width: 109 }} />)}
                </View>
              </View>
            );
          })}
          <T size={12} tone={color.muted} style={{ marginTop: 28, textAlign: "center" }}>Badges are private until you join a group. Nobody is ranked by them.</T>
        </>
      ) : null}
    </Screen>
  );
}
