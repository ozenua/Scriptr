import { earnedBadges } from "@/lib/progress/compute";
import { router } from "expo-router";
import { BookOpen, ChevronLeft, ChevronRight, Settings, Share as ShareIcon, Share2, Zap } from "lucide-react-native";
import { useState } from "react";
import { Pressable, Share, View } from "react-native";
import { Avatar } from "~/components/avatar";
import { NoteRow } from "~/components/note-card";
import { BadgeCoin } from "~/components/badge-coin";
import { Screen } from "~/components/screen";
import { Card, CircleButton, Empty, Loading, T } from "~/components/ui";
import { displayName, useAuth } from "~/lib/auth";
import { inviteLink } from "~/lib/community";
import { noteCards, savedNotes } from "~/lib/notes";
import { loadProgress } from "~/lib/progress";
import { loadProfileExtras, loadSettings, mySharedNotes, yearDays } from "~/lib/settings";
import { useLoad } from "~/lib/use-load";
import { color } from "~/theme";

type Tab = "activity" | "saved" | "shared";

async function load() {
  const [settings, extras, progress, year, recent, shared, saved] = await Promise.all([
    loadSettings(), loadProfileExtras(), loadProgress(), yearDays(), noteCards({ limit: 5, order: "updated" }), mySharedNotes(),
    savedNotes().then((notes) => ({ notes, error: null as string | null })).catch((e: unknown) => ({ notes: [], error: e instanceof Error ? e.message : "Couldn't load saved notes." })),
  ]);
  return { settings, extras, progress, year, recent, shared, saved };
}

/** Short age for activity rows: "now", "3h", "2d", "5w". */
function ago(iso: string) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso.length === 10 ? iso + "T12:00:00" : iso).getTime()) / 60000));
  if (mins < 60) return mins < 1 ? "now" : `${mins}m`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h}h`;
  const d = Math.round(h / 24);
  return d < 7 ? `${d}d` : `${Math.round(d / 7)}w`;
}

const monthYear = (iso: string) => new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" }).format(new Date(iso));
const dayMonth = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" }).format(new Date(iso + "T12:00:00"));

/** Figma "YOU / profile": avatar, name, tabs, stat tiles, badges and recent activity. */
export default function Profile() {
  const { session } = useAuth();
  const { data, error, refreshing, refresh } = useLoad(load);
  const [tab, setTab] = useState<Tab>("activity");

  const name = data?.settings.profile.full_name || displayName(session);
  const since = session?.user.created_at ? `Writing since ${monthYear(session.user.created_at)}` : "";
  const subtitle = [since, data?.extras.location].filter(Boolean).join(" · ");
  const p = data?.progress?.progress;
  const earned = p ? earnedBadges(p.badges) : [];

  const share = () => {
    const code = data?.settings.profile.friend_code;
    const message = code ? `Add me on Scriptr, where I keep my sermon and Bible study notes: ${inviteLink("friend", code)}` : "I keep my sermon and Bible study notes on Scriptr.";
    Share.share({ message }).catch(() => {});
  };

  return (
    <Screen tabBar={false} refreshing={refreshing} onRefresh={refresh}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <CircleButton label="Back" onPress={() => router.back()}><ChevronLeft size={22} color={color.ink} /></CircleButton>
        <View style={{ flex: 1 }} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: color.surface, borderRadius: 22, paddingHorizontal: 4, height: 44 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Share your profile" onPress={share} hitSlop={4} style={({ pressed }) => ({ padding: 10, opacity: pressed ? 0.5 : 1 })}>
            <ShareIcon size={19} color={color.ink} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Edit profile" onPress={() => router.push("/profile/edit")} hitSlop={4} style={({ pressed }) => ({ padding: 10, opacity: pressed ? 0.5 : 1 })}>
            <Settings size={19} color={color.ink} />
          </Pressable>
        </View>
      </View>

      <View style={{ gap: 16, marginTop: 24 }}>
        <Avatar url={data?.extras.avatarUrl} letters={(name[0] ?? "S").toUpperCase()} size={88} />
        <T size={30} weight="bold" style={{ lineHeight: 38 }}>{name}</T>
        {subtitle ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <BookOpen size={17} color={color.secondary} />
            <T size={14} tone={color.secondary} lines={1} style={{ flex: 1 }}>{subtitle}</T>
          </View>
        ) : null}
        {data?.extras.bio ? <T size={15} tone={color.body} style={{ lineHeight: 22 }}>{data.extras.bio}</T> : null}

        <View style={{ flexDirection: "row", gap: 26, paddingTop: 6 }} accessibilityRole="tablist">
          {(["activity", "saved", "shared"] as Tab[]).map((t) => (
            <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} onPress={() => setTab(t)} style={{ alignItems: "center", gap: 8 }}>
              <T size={16} weight={tab === t ? "semibold" : "medium"} tone={tab === t ? color.ink : color.muted}>{t === "activity" ? "Activity" : t === "saved" ? "Saved" : "Shared"}</T>
              <View style={{ height: 2.5, width: "100%", minWidth: 40, borderRadius: 2, backgroundColor: tab === t ? "#191919" : "transparent" }} />
            </Pressable>
          ))}
        </View>
        <View style={{ height: 1, backgroundColor: "#e8e8e8", marginTop: -16 }} />

        {error ? <T size={14} tone={color.danger}>{error}</T> : null}
        {!data && !error ? <Loading /> : null}

        {data && tab === "activity" ? (
          <>
            {p ? (
              <View style={{ flexDirection: "row", gap: 13 }}>
                <Tile label="Writing streak" value={String(p.streak.current)} icon={<Zap size={22} color={color.coral} />} foot={`Best: ${p.streak.longest}`} />
                <Tile label="Days written this year" value={String(data.year.count)} foot={data.year.since ? `Since ${dayMonth(data.year.since)}` : "Write a note to start"} />
              </View>
            ) : null}

            {p ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`Badges, ${earned.length} earned`} onPress={() => router.push("/badges")}>
                <Card style={{ padding: 20, gap: 16 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <T size={18} weight="semibold" style={{ flex: 1 }}>Badges</T>
                    <T size={16} weight="semibold" tone={color.secondary}>{earned.length}</T>
                    <ChevronRight size={17} color={color.muted} />
                  </View>
                  {earned.length ? (
                    <View style={{ flexDirection: "row" }}>
                      {earned.slice(0, 6).map((b, i) => (
                        <View key={b.id} style={{ marginLeft: i ? -10 : 0, borderRadius: 26, borderWidth: 2, borderColor: color.surface }}>
                          <BadgeCoin group={b.group} size={52} />
                        </View>
                      ))}
                    </View>
                  ) : <T size={14} tone={color.secondary}>Your first badge comes with your first note.</T>}
                </Card>
              </Pressable>
            ) : null}

            <T size={11} weight="semibold" tone={color.grey}>RECENT</T>
            {earned[0] || data.recent.length ? (
              <Card>
                {earned[0] ? (
                  <ActivityRow onPress={() => router.push(`/badges/${earned[0]!.id}`)} icon={<BadgeCoin group={earned[0].group} size={36} />} text={`You earned the ${earned[0].name} badge`} when={earned[0].earnedOn ? ago(earned[0].earnedOn) : ""} first />
                ) : null}
                {data.recent.slice(0, earned[0] ? 3 : 4).map((n, i) => (
                  <ActivityRow key={n.id} onPress={() => router.push(`/note/${n.id}`)} icon={<BookOpen size={22} color={color.icon} />} text={`You wrote ${n.title || "an untitled note"}`} when={ago(n.updated_at)} first={!earned[0] && i === 0} />
                ))}
              </Card>
            ) : <Empty title="Nothing yet" body="Notes you write and badges you earn show up here." />}
          </>
        ) : null}

        {data && tab === "saved" ? (
          data.saved.notes.length ? (
            <View style={{ gap: 12 }}>
              {data.saved.notes.map((n) => <Card key={n.id}><NoteRow note={n} /></Card>)}
            </View>
          ) : (
            <Empty title="Nothing saved yet" body={data.saved.error ?? "Tap the bookmark at the top of a note to save it here, so it's easy to find again."} />
          )
        ) : null}

        {data && tab === "shared" ? (
          data.shared.length ? (
            <Card>
              {data.shared.map((s, i) => (
                <ActivityRow key={`${s.groupId}:${s.noteId}`} onPress={() => router.push(`/group/${s.groupId}/note/${s.noteId}`)} icon={<Share2 size={20} color={color.icon} />} text={`${s.title}${s.group ? ` · ${s.group}` : ""}`} when={ago(s.at)} first={i === 0} />
              ))}
            </Card>
          ) : <Empty title="Nothing shared yet" body="Share a note with one of your groups and it shows up here." />
        ) : null}
      </View>
    </Screen>
  );
}

function Tile({ label, value, icon, foot }: { label: string; value: string; icon?: React.ReactNode; foot: string }) {
  return (
    <Card style={{ flex: 1, paddingHorizontal: 18, paddingVertical: 20, gap: 6 }}>
      <T size={13} weight="medium" tone={color.secondary}>{label}</T>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingTop: 6 }}>
        <T size={34} weight="bold" style={{ lineHeight: 44 }}>{value}</T>
        {icon}
      </View>
      <T size={12} tone={color.muted}>{foot}</T>
    </Card>
  );
}

function ActivityRow({ icon, text, when, first, onPress }: { icon: React.ReactNode; text: string; when: string; first?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 18, paddingVertical: 16, borderTopWidth: first ? 0 : 1, borderTopColor: color.sunken, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ width: 36, alignItems: "center" }}>{icon}</View>
      <T size={14} weight="medium" tone={color.text} style={{ flex: 1, lineHeight: 20 }}>{text}</T>
      <T size={12} tone={color.muted}>{when}</T>
    </Pressable>
  );
}
