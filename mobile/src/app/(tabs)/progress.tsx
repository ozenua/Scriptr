import { earnedBadges, nextBadges, type Progress } from "@/lib/progress/compute";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { BookOpen, ChevronRight, PenLine, Zap, type LucideIcon } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { BadgeCoin } from "~/components/badge-coin";
import { BadgeEarned } from "~/components/badge-earned";
import { Screen } from "~/components/screen";
import { Card, Empty, Loading, T } from "~/components/ui";
import { activityCounts, loadProgress, toGo } from "~/lib/progress";
import { useLoad } from "~/lib/use-load";
import { color } from "~/theme";

/** How many weeks the activity grid shows, newest on the right. */
const WEEKS = 4;

const LETTER = ["S", "M", "T", "W", "T", "F", "S"];
const letter = (d: string) => LETTER[new Date(d + "T00:00:00Z").getUTCDay()];

/** Activity squares: grey for rest days, then deeper coral for more writing that day. */
const heat = (n: number) => (n === 0 ? "#ececec" : n === 1 ? "#ffd9c9" : n <= 3 ? "#ffb08f" : color.coral);

/** Figma "PROGRESS / page": streak card, 8-week activity, all-time totals and badges. */
export default function ProgressTab() {
  const { data, error, refreshing, refresh } = useLoad(async () => {
    const loaded = await loadProgress();
    if (!loaded) return { loaded: null, activity: {} as Record<string, number> };
    const weeks = loaded.progress.recentWeeks.slice(-WEEKS);
    return { loaded, activity: await activityCounts(weeks[0].start, loaded.progress.today) };
  });
  const loaded = data?.loaded;

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <T size={28} weight="bold" style={{ marginTop: 12 }}>Progress</T>
      {error ? <View style={{ marginTop: 20 }}><Empty title="Couldn't load your progress" body={error} /></View> : null}
      {!data && !error ? <Loading /> : null}
      {data && !loaded ? <View style={{ marginTop: 20 }}><Empty title="Progress is being set up" body="Check back shortly. Every note you write already counts." /></View> : null}
      {loaded ? (
        <View style={{ marginTop: 22, gap: 16 }}>
          <Streak p={loaded.progress} goal={loaded.prefs.weeklyGoal} />
          <Activity p={loaded.progress} activity={data.activity} />
          <T size={11} weight="semibold" tone={color.grey} style={{ marginTop: 4 }}>ALL TIME</T>
          <Totals p={loaded.progress} />
          <Badges p={loaded.progress} />
          <BadgeEarned key={loaded.fresh.map((b) => b.id).join()} badges={loaded.fresh} progress={loaded.progress} />
        </View>
      ) : null}
    </Screen>
  );
}

function Streak({ p, goal }: { p: Progress; goal: number }) {
  const { streak, week, today } = p;
  return (
    <View style={{ backgroundColor: "#191919", borderRadius: 28, paddingHorizontal: 24, paddingVertical: 26, gap: 18 }} accessible accessibilityLabel={`${streak.current} day streak, best ${streak.longest}. This week ${week.active} of ${goal} days.`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 6 }}>
          <T size={52} weight="bold" tone="#ffffff" style={{ lineHeight: 57 }}>{streak.current}</T>
          <Zap size={28} color={color.coral} strokeWidth={2} />
        </View>
        {streak.status !== "none" ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#2a2d32", borderRadius: 14, paddingHorizontal: 12, paddingVertical: 7 }}>
            {streak.status === "done" ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: "#6fcf97" }} /> : null}
            <T size={12} weight="semibold" tone="#f3f3f3">{streak.status === "done" ? "Written today" : "Write today to keep it"}</T>
          </View>
        ) : null}
      </View>
      <T size={14} tone="#9ba1a9" style={{ marginTop: -6 }}>Day streak · best {streak.longest}</T>
      <View style={{ height: 1, backgroundColor: "#2a2d32" }} />
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: "row" }}>
          <T size={13} weight="medium" tone="#9ba1a9" style={{ flex: 1 }}>This week</T>
          <T size={13} weight="semibold" tone="#ff8f67">{week.active} of {goal} days</T>
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          {week.days.map((d) => {
            const isToday = d.date === today;
            return (
              <View key={d.date} style={{ alignItems: "center", gap: 6 }}>
                <View
                  style={{
                    width: 26, height: 26, borderRadius: 13,
                    ...(d.active
                      ? { backgroundColor: color.coral }
                      : isToday
                        ? { borderWidth: 1.4, borderStyle: "dashed", borderColor: color.coral }
                        : { backgroundColor: d.future ? "#2a2d32" : "rgba(255,124,80,0.3)" }),
                  }}
                />
                <T size={11} weight="medium" tone="#8e8e93">{letter(d.date)}</T>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}

function Activity({ p, activity }: { p: Progress; activity: Record<string, number> }) {
  const weeks = p.recentWeeks.slice(-WEEKS);
  const days = weeks.reduce((s, w) => s + w.active, 0);
  return (
    <Card style={{ padding: 20, gap: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <T size={16} weight="semibold" style={{ flex: 1 }}>Study activity</T>
        <T size={12} tone={color.grey}>Last {WEEKS} weeks</T>
      </View>
      {/* Rows are weeks, oldest at the top; columns are the days of the week, as in the streak card. */}
      <View style={{ gap: 8 }} accessible accessibilityLabel={`${days} study days in the last ${WEEKS} weeks`}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          {weeks[0].days.map((d) => (
            <T key={d.date} size={11} weight="medium" tone={color.grey} style={{ width: 36, textAlign: "center" }}>{letter(d.date)}</T>
          ))}
        </View>
        {weeks.map((w) => (
          <View key={w.start} style={{ flexDirection: "row", justifyContent: "space-between" }}>
            {w.days.map((d) => {
              const n = activity[d.date] ?? (d.active ? 1 : 0);
              const isToday = d.date === p.today;
              return (
                <View
                  key={d.date}
                  style={{
                    width: 36, height: 36, borderRadius: 10,
                    ...(d.future
                      ? { backgroundColor: "#f0f0f0" }
                      : isToday && !n
                        ? { borderWidth: 1.4, borderStyle: "dashed", borderColor: color.coral }
                        : { backgroundColor: heat(n) }),
                  }}
                />
              );
            })}
          </View>
        ))}
      </View>
      <T size={12} tone={color.grey}>Rest days are grey. Darker squares mean more writing that day.</T>
    </Card>
  );
}

function Totals({ p }: { p: Progress }) {
  const t = p.totals;
  const items: [number, string, LucideIcon][] = [
    [t.activeDays, t.activeDays === 1 ? "day written" : "days written", Zap],
    [t.notes, t.notes === 1 ? "note" : "notes", PenLine],
    [t.scriptures, t.scriptures === 1 ? "scripture" : "scriptures", BookOpen],
    [t.books, t.books === 1 ? "book" : "books", BookOpen],
  ];
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
      {items.map(([n, label, Icon]) => (
        <View key={label} style={{ flexBasis: "47%", flexGrow: 1, backgroundColor: color.surface, borderRadius: 22, padding: 18, gap: 4 }} accessible accessibilityLabel={`${n} ${label}`}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <T size={28} weight="bold">{n}</T>
            <Icon size={18} color={color.faint} strokeWidth={1.8} />
          </View>
          <T size={13} tone={color.secondary}>{label}</T>
        </View>
      ))}
    </View>
  );
}

function Badges({ p }: { p: Progress }) {
  const earned = earnedBadges(p.badges);
  const next = nextBadges(p.badges, 1)[0];
  const open = (path: string) => {
    Haptics.selectionAsync().catch(() => {});
    router.push(path as never);
  };
  return (
    <Card style={{ padding: 20, gap: 16 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Badges, ${earned.length} of ${p.badges.length} earned`} onPress={() => open("/badges")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, opacity: pressed ? 0.6 : 1 })}>
        <T size={16} weight="semibold" style={{ flex: 1 }}>Badges</T>
        <T size={14} weight="medium" tone={color.secondary}>{earned.length} of {p.badges.length}</T>
        <ChevronRight size={16} color={color.secondary} />
      </Pressable>
      {earned.length ? (
        <View style={{ flexDirection: "row" }}>
          {earned.slice(0, 6).map((b, i) => (
            <Pressable key={b.id} accessibilityRole="button" accessibilityLabel={b.name} onPress={() => open(`/badges/${b.id}`)} style={{ marginRight: i < Math.min(earned.length, 6) - 1 ? -10 : 0, zIndex: 10 - i }}>
              <BadgeCoin group={b.group} size={48} />
            </Pressable>
          ))}
        </View>
      ) : null}
      {next ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => open(`/badges/${next.id}`)}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: pressed ? color.sunken : color.page, borderRadius: 16, padding: 14 })}
        >
          <BadgeCoin group={next.group} locked size={32} />
          <View style={{ flex: 1, gap: 2 }}>
            <T size={13} weight="medium" tone={color.text} lines={1}>{next.name} · {toGo(next)}</T>
            <T size={11.5} tone={color.grey}>Your next badge</T>
          </View>
        </Pressable>
      ) : null}
    </Card>
  );
}
