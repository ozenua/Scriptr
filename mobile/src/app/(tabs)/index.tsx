import { router } from "expo-router";
import { ArrowRight, Bell, ChevronRight, Layers, Search } from "lucide-react-native";
import { Fragment } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { BadgeCoin } from "~/components/badge-coin";
import { BadgeEarned } from "~/components/badge-earned";
import { earnedBadges } from "@/lib/progress/compute";
import { EmptyState } from "~/components/empty-state";
import { myNotifications } from "~/lib/community";
import { NoteRow } from "~/components/note-card";
import { Screen } from "~/components/screen";
import { Card, Divider, Empty, Loading, Pill, SectionHeader, T } from "~/components/ui";
import { displayName, initials, useAuth } from "~/lib/auth";
import { recentScriptures } from "~/lib/home";
import { loadProgress } from "~/lib/progress";
import { returnTo } from "~/lib/library";
import { startNote } from "~/lib/new-note";
import { passage, preferredBible } from "~/lib/sermon";
import { saveNotesForOffline, dayLabel, groupByDay, localISO, longDate, noteCards, passageLabel, seriesList } from "~/lib/notes";
import { useLoad } from "~/lib/use-load";
import { loadProfileExtras } from "~/lib/settings";
import { Avatar } from "~/components/avatar";
import { color } from "~/theme";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

const DOW = ["M", "T", "W", "T", "F", "S", "S"];
const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven"];

function weekLine(days: number, today: boolean) {
  if (!days) return "Nothing written this week yet. Today is a good day to start.";
  if (days === 7) return "Every day this week. That is a full week.";
  return `${WORDS[days]} ${days === 1 ? "day" : "days"} in this week${today ? ", including today" : ""}.`;
}

function lastIn(iso: string) {
  const d = new Date(iso + "T00:00:00");
  const days = Math.round((Date.now() - d.getTime()) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return `on ${d.toLocaleDateString("en-GB", { weekday: "long" })}`;
  return `in ${d.toLocaleDateString("en-GB", { month: "long", ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }) })}`;
}

/** Figma "Return to": the passage written on most recently, its opening words, and how often. */
function ReturnTo({ refKey, count, last }: { refKey: string; count: number; last: string }) {
  const label = passageLabel(refKey) ?? refKey;
  const { data } = useLoad(async () => {
    const p = await passage(refKey, await preferredBible().catch(() => null));
    return p;
  }, [refKey]);
  const text = data?.text.replace(/\[\d+\]\s*/g, "").replace(/\s+/g, " ").trim();
  const open = () => router.push({ pathname: "/search", params: { q: label } });
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Return to ${label}`} onPress={open} style={({ pressed }) => ({ marginTop: 20, opacity: pressed ? 0.85 : 1 })}>
      <Card style={{ padding: 16, gap: 10 }}>
        <T size={11} weight="medium" tone={color.secondary} style={{ letterSpacing: 0.4 }}>RETURN TO</T>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <T size={24} weight="semibold" tone={color.text} lines={1} style={{ flex: 1 }}>{label}</T>
          <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: color.accentSoft, alignItems: "center", justifyContent: "center" }}>
            <ArrowRight size={18} color={color.coral} />
          </View>
        </View>
        {text ? <T size={15} tone={color.body} lines={2} style={{ lineHeight: 23 }}>“{text}”</T> : null}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {data?.abbreviation ? (
            <View style={{ borderRadius: 999, backgroundColor: color.sunken, paddingHorizontal: 8, paddingVertical: 3 }}>
              <T size={11} weight="medium" tone={color.secondary}>{data.abbreviation}</T>
            </View>
          ) : null}
          <T size={12} tone={color.muted} lines={1} style={{ flex: 1 }}>
            You have written on this {count === 1 ? "once" : `${count} times`} · last {lastIn(last)}
          </T>
        </View>
      </Card>
    </Pressable>
  );
}

export default function Home() {
  const { session } = useAuth();
  const name = displayName(session);
  const { data, error, refreshing, refresh } = useLoad(async () => {
    const [recent, series, scriptures, progress, back, nudges, extras] = await Promise.all([
      noteCards({ order: "newest", limit: 60 }),
      seriesList(3),
      recentScriptures(10).catch(() => []),
      loadProgress().catch(() => null),
      returnTo().catch(() => null),
      myNotifications().catch(() => []),
      loadProfileExtras().catch(() => null),
    ]);
    saveNotesForOffline().catch(() => undefined); // background: every recent note opens offline later
    return { recent, series, scriptures, progress, badges: progress ? earnedBadges(progress.progress.badges) : [], back, unread: nudges.filter((n) => n.unread).length, avatarUrl: extras?.avatarUrl ?? null };
  });

  // This week (Monday to Sunday): which days have a note.
  const now = new Date();
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const week = DOW.map((_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return localISO(d);
  });
  const today = localISO();
  const written = new Set((data?.recent ?? []).map((n) => n.note_date));
  const daysIn = week.filter((d) => written.has(d)).length;
  const groups = groupByDay((data?.recent ?? []).slice(0, 5));

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Your profile" onPress={() => router.push("/profile")} style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, backgroundColor: color.accentSoft, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}>
          <Avatar url={data?.avatarUrl} letters={initials(name)} size={48} bg={color.accentSoft} ink={color.accent} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <T size={18} weight="semibold" lines={1}>{greeting()}, {name.split(" ")[0]}</T>
          <T size={13} tone={color.secondary}>{longDate(today)}</T>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: color.surface, borderRadius: 22, paddingHorizontal: 4, height: 44 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={data?.unread ? `Notifications, ${data.unread} new` : "Notifications"} onPress={() => router.push("/notifications")} hitSlop={4} style={({ pressed }) => ({ padding: 10, opacity: pressed ? 0.5 : 1 })}>
            <Bell size={19} color={color.ink} />
            {data?.unread ? (
              <View pointerEvents="none" style={{ position: "absolute", top: 2, right: 1, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: color.accent, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: color.surface }}>
                <T size={10} weight="semibold" tone="#fff">{data.unread > 9 ? "9+" : data.unread}</T>
              </View>
            ) : null}
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Search" onPress={() => router.push("/search")} hitSlop={4} style={({ pressed }) => ({ padding: 10, opacity: pressed ? 0.5 : 1 })}>
            <Search size={19} color={color.ink} />
          </Pressable>
        </View>
      </View>

      {error ? <View style={{ marginTop: 24 }}><Empty title="Couldn't load your notes" body={error} /></View> : null}
      {!data && !error ? <Loading /> : null}

      {data && !data.recent.length ? (
        <View style={{ marginTop: 60 }}>
          <EmptyState title="Nothing written yet" body={"Start writing the moment the message begins.\nSpeaker and series can wait."} action="Start a note" onAction={() => startNote("sermon")} />
        </View>
      ) : null}

      {groups.map((g) => (
        <View key={g.day}>
          <SectionHeader title={dayLabel(g.day, true)} />
          <Card>
            {g.items.map((n, i) => (
              <Fragment key={n.id}>
                {i ? <Divider /> : null}
                <NoteRow note={n} chips={false} />
              </Fragment>
            ))}
          </Card>
        </View>
      ))}

      {data?.back ? <ReturnTo refKey={data.back.ref_key} count={data.back.note_count} last={data.back.last_referenced} /> : null}

      {data?.recent.length ? (
        <View style={{ marginTop: 20 }}>
          <Pill label="See all notes" onPress={() => router.navigate("/notes")} right={<ChevronRight size={16} color={color.ink} />} />
        </View>
      ) : null}

      {data?.series.length ? (
        <>
          <SectionHeader title="Recent Series" action="View series" onAction={() => router.navigate({ pathname: "/notes", params: { tab: "series" } })} />
          <Card>
            {data.series.map((s, i) => (
              <Fragment key={s.id}>
                {i ? <Divider /> : null}
                <Pressable onPress={() => router.push(`/series/${s.id}`)} style={({ pressed }) => ({ padding: 18, gap: 6, backgroundColor: pressed ? color.sunken : color.surface })}>
                  <T size={16} weight="medium" lines={1}>{s.title}</T>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Layers size={14} color={color.coral} />
                    <T size={14} tone={color.secondary}>{s.count} {s.count === 1 ? "Note" : "Notes"}</T>
                  </View>
                </Pressable>
              </Fragment>
            ))}
          </Card>
        </>
      ) : null}

      {data?.badges?.length ? (
        <Card style={{ marginTop: 28, paddingVertical: 20, gap: 20 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 20 }}>
            <T size={16}>Badges</T>
            <Pressable accessibilityRole="button" onPress={() => router.push("/badges")} hitSlop={8}>
              <T size={14} tone={color.secondary}>See all</T>
            </Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20 }}>
            {data.badges.slice(0, 8).map((b) => (
              <Pressable
                key={b.id}
                accessibilityRole="button"
                accessibilityLabel={`${b.name} badge`}
                onPress={() => router.push(`/badges/${b.id}`)}
                style={({ pressed }) => ({ width: 95, alignItems: "center", gap: 8, transform: [{ scale: pressed ? 0.95 : 1 }] })}
              >
                <BadgeCoin group={b.group} size={59} />
                <T size={14} weight="semibold" style={{ textAlign: "center" }}>{b.name}</T>
              </Pressable>
            ))}
          </ScrollView>
        </Card>
      ) : null}

      {data?.scriptures?.length ? (
        <>
          <SectionHeader title="Recent Scriptures" />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
            {data.scriptures.map((k) => (
              <Pressable
                key={k}
                accessibilityRole="button"
                onPress={() => router.push({ pathname: "/search", params: { q: passageLabel(k) ?? k } })}
                style={({ pressed }) => ({ backgroundColor: color.inverse, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, opacity: pressed ? 0.7 : 1 })}
              >
                <T size={12} tone={color.onInverse}>{passageLabel(k) ?? k}</T>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}

      {data ? (
        <Card style={{ marginTop: 28, padding: 18, gap: 14 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
            <T size={17} weight="semibold">This week</T>
            <T size={13} tone={color.secondary}>{daysIn} of 7 days</T>
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            {week.map((d, i) => {
              const done = written.has(d);
              const isToday = d === today;
              return (
                <View key={d} style={{ alignItems: "center", gap: 8 }}>
                  <T size={11} tone={isToday ? color.ink : color.faint} weight={isToday ? "semibold" : "regular"}>{DOW[i]}</T>
                  <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: done ? color.coral : d > today ? color.hairline : color.accentSoft, borderWidth: isToday && !done ? 1.5 : 0, borderStyle: "dashed", borderColor: color.coral }} />
                </View>
              );
            })}
          </View>
          <T size={13} tone={color.secondary}>{weekLine(daysIn, written.has(today))}</T>
        </Card>
      ) : null}
      {data?.progress?.fresh.length ? (
        <BadgeEarned key={data.progress.fresh.map((b) => b.id).join()} badges={data.progress.fresh} progress={data.progress.progress} />
      ) : null}
    </Screen>
  );
}
