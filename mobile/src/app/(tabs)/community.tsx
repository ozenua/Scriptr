import { useRouter } from "expo-router";
import { Bell, BookUser, ChevronRight, Heart, Link2, Lock, Plus, Ticket, UserPlus } from "lucide-react-native";
import { useState } from "react";
import { Alert, Pressable, Share, View } from "react-native";
import { Avatar, AvatarStack, Bar, ChoiceChip, DashedButton, ErrorLine, Field, SheetButton, SheetHead, WeekDots, weekCaption } from "~/components/community";
import { confirmBlock, ReportSheet } from "~/components/safety";
import { Screen } from "~/components/screen";
import { Segmented } from "~/components/segmented";
import { Sheet } from "~/components/sheet";
import { Card, Loading, T } from "~/components/ui";
import {
  addFriendByCode, challengeStatus, createGroup, findByEmail, firstName, groupShare, inviteLink, joinGroup, loadCommunity, myNotifications,
  removeFriend, requestFriend, respondFriend, scoreChallenge, sendEncouragement,
  type Community, type Friend, type Match, type ReportTarget,
} from "~/lib/community";
import { useLoad } from "~/lib/use-load";
import { color } from "~/theme";

type Tab = "groups" | "friends";
type Open = null | "group" | "friends" | "requests" | "join" | { encourage: Friend };

export default function CommunityTab() {
  const router = useRouter();
  const { data, error, refreshing, refresh } = useLoad(async () => ({ c: await loadCommunity(), unread: (await myNotifications()).filter((n) => n.unread).length }));
  const [tab, setTab] = useState<Tab>("groups");
  const [open, setOpen] = useState<Open>(null);
  const c = data?.c;
  const unseen = data?.unread ?? 0;
  const bell = (c?.incoming.length ?? 0) + unseen;
  const close = () => setOpen(null);
  const done = () => { close(); refresh(); };
  const [report, setReport] = useState<ReportTarget | null>(null);
  const friendOptions = (f: Friend) => {
    const name = firstName(f.full_name);
    Alert.alert(f.full_name, undefined, [
      { text: `Encourage ${name}`, onPress: () => setOpen({ encourage: f }) },
      { text: `Report ${name}`, onPress: () => setReport({ kind: "person", id: f.id, name: f.full_name }) },
      { text: `Block ${name}`, style: "destructive", onPress: () => confirmBlock(f.id, f.full_name, refresh) },
      { text: "Remove friend", style: "destructive", onPress: () => Alert.alert(`Remove ${name}?`, "You stop seeing each other's weeks.", [
        { text: "Cancel", style: "cancel" },
        { text: "Remove", style: "destructive", onPress: async () => { try { await removeFriend(f.id); refresh(); } catch (e) { Alert.alert("Couldn't do that", e instanceof Error ? e.message : ""); } } },
      ]) },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  const empty = c && !c.groups.length && !c.friends.length && !c.incoming.length && !c.outgoing.length;

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 18 }}>
        <T size={28} weight="bold" style={{ flex: 1 }}>Community</T>
        {c && !empty ? (
          <Pressable accessibilityRole="button" accessibilityLabel={bell ? `Requests, ${bell} new` : "Requests"} onPress={() => setOpen("requests")} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: color.surface, alignItems: "center", justifyContent: "center" }}>
            <Bell size={20} color={color.icon} />
            {bell ? (
              <View style={{ position: "absolute", top: 4, right: 3, minWidth: 15, height: 15, borderRadius: 8, backgroundColor: color.coral, alignItems: "center", justifyContent: "center", paddingHorizontal: 3 }}>
                <T size={9} weight="bold" tone="#fff">{bell}</T>
              </View>
            ) : null}
          </Pressable>
        ) : null}
      </View>

      {!data && !error ? <Loading /> : null}
      {error && !data ? <T tone={color.danger}>{error}</T> : null}
      {data && !c ? <T tone={color.secondary}>Community isn't set up on the server yet.</T> : null}

      {empty ? (
        <EmptyCommunity onGroup={() => setOpen("group")} onFriends={() => setOpen("friends")} onJoin={() => setOpen("join")} />
      ) : c ? (
        <View style={{ gap: 14 }}>
          <Segmented items={[{ key: "groups", label: "Groups" }, { key: "friends", label: "Friends" }]} value={tab} onChange={setTab} />
          {tab === "groups" ? (
            <>
              {c.groups.map((g) => <GroupCard key={g.id} c={c} g={g} onPress={() => router.push(`/group/${g.id}`)} />)}
              <DashedButton label="New group" icon={<Plus size={18} color={color.secondary} />} onPress={() => setOpen("group")} />
              <Pressable onPress={() => setOpen("join")} hitSlop={6} style={{ alignSelf: "center", paddingVertical: 4 }}>
                <T size={14} weight="medium" tone={color.secondary}>Have an invite code? Join a group</T>
              </Pressable>
            </>
          ) : (
            <>
              {c.incoming.length ? (
                <Pressable onPress={() => setOpen("requests")} style={{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: color.accentSoft, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 16 }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T size={15} weight="semibold" tone={color.inverse}>{c.incoming.length} friend {c.incoming.length === 1 ? "request" : "requests"}</T>
                    <T size={12} tone={color.secondary}>{firstName(c.incoming[0].full_name)}{c.incoming.length > 1 ? ` and ${c.incoming.length - 1 === 1 ? "one other" : `${c.incoming.length - 1} others`}` : ""}</T>
                  </View>
                  <ChevronRight size={18} color={color.coral} />
                </Pressable>
              ) : null}
              {c.friends.length ? (
                <Card>
                  {c.friends.map((f, i) => (
                    <View key={f.id}>
                      {i ? <View style={{ height: 1, backgroundColor: color.sunken }} /> : null}
                      <Pressable accessibilityRole="button" accessibilityHint="Encourage, report or block" onPress={() => friendOptions(f)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingVertical: 16, opacity: pressed ? 0.7 : 1 })}>
                        <Avatar id={f.id} name={f.full_name} />
                        <View style={{ flex: 1, gap: 6 }}>
                          <T size={16} weight="medium" lines={1}>{f.full_name}</T>
                          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                            <WeekDots p={c.progress[f.id]} />
                            <T size={11} weight="medium" tone="#808080">{weekCaption(c.progress[f.id])}</T>
                          </View>
                        </View>
                        <Pressable accessibilityRole="button" accessibilityLabel={`Encourage ${firstName(f.full_name)}`} onPress={() => setOpen({ encourage: f })} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: color.field, alignItems: "center", justifyContent: "center" }}>
                          <Heart size={17} color={color.coral} />
                        </Pressable>
                      </Pressable>
                    </View>
                  ))}
                </Card>
              ) : (
                <Card style={{ padding: 20 }}><T size={14} tone={color.secondary}>No friends yet. Add someone you study with to see each other's weeks.</T></Card>
              )}
              {c.outgoing.length ? <T size={12} tone={color.grey}>Waiting on {c.outgoing.map((o) => firstName(o.full_name)).join(", ")}</T> : null}
              <DashedButton label="Add friends" icon={<UserPlus size={18} color={color.secondary} />} onPress={() => setOpen("friends")} />
            </>
          )}
        </View>
      ) : null}

      <NewGroupSheet visible={open === "group"} onClose={close} onCreated={(id) => { done(); router.push(`/group/${id}`); }} />
      <AddFriendsSheet visible={open === "friends"} onClose={close} onDone={done} code={c?.profile?.friend_code ?? null} />
      <JoinSheet visible={open === "join"} onClose={close} onJoined={(id) => { done(); if (id) router.push(`/group/${id}`); }} />
      <RequestsSheet visible={open === "requests"} onClose={close} onChanged={refresh} incoming={c?.incoming ?? []} unread={unseen} onNotifications={() => { close(); router.push("/notifications"); }} />
      <ReportSheet target={report} onClose={() => setReport(null)} />
      <EncourageSheet friend={typeof open === "object" && open ? open.encourage : null} progress={c} onClose={close} />
    </Screen>
  );
}

function EmptyCommunity({ onGroup, onFriends, onJoin }: { onGroup: () => void; onFriends: () => void; onJoin: () => void }) {
  const ring = { borderWidth: 3, borderColor: color.page, alignItems: "center" as const, justifyContent: "center" as const };
  return (
    <View style={{ alignItems: "center", paddingTop: 90 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <View style={[ring, { width: 54, height: 54, borderRadius: 27, backgroundColor: color.study, marginRight: -14 }]}><T size={20} weight="semibold" tone="#fff">G</T></View>
        <View style={[ring, { width: 72, height: 72, borderRadius: 36, backgroundColor: color.coral, marginRight: -14, zIndex: 1 }]}><T size={26} weight="semibold" tone="#fff">S</T></View>
        <View style={[ring, { width: 54, height: 54, borderRadius: 27, backgroundColor: "#02a6ff" }]}><T size={20} weight="semibold" tone="#fff">T</T></View>
      </View>
      <T size={22} weight="bold" style={{ marginTop: 28 }}>Better with company</T>
      <T size={15} tone={color.secondary} style={{ textAlign: "center", lineHeight: 23, marginTop: 4 }}>
        Start a group for your Bible study, or add a friend. You will see each other's weeks — never each other's notes, unless you share one.
      </T>
      <View style={{ alignSelf: "stretch", gap: 10, marginTop: 28 }}>
        <SheetButton label="Create a group" onPress={onGroup} />
        <SheetButton label="Add friends" tone="light" onPress={onFriends} />
        <Pressable onPress={onJoin} hitSlop={6} style={{ alignSelf: "center", paddingVertical: 8 }}>
          <T size={14} weight="medium" tone={color.secondary}>Have an invite code? Join a group</T>
        </Pressable>
      </View>
    </View>
  );
}

function GroupCard({ c, g, onPress }: { c: Community; g: Community["groups"][number]; onPress: () => void }) {
  const ch =
    c.challenges.find((x) => x.group_id === g.id && challengeStatus(x, c.today) === "active") ??
    c.challenges.find((x) => x.group_id === g.id && challengeStatus(x, c.today) === "upcoming");
  const standings = ch ? g.people.map((m) => scoreChallenge(ch, m.user_id, c.progress[m.user_id]?.days ?? [], c.today)) : [];
  const mine = standings.find((s) => s.userId === c.me);
  const unit = ch?.kind === "notes" ? "notes" : ch?.kind === "weekly_days" ? "weeks" : "days";
  const upcoming = ch && challengeStatus(ch, c.today) === "upcoming";
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
      <Card style={{ padding: 20, gap: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Avatar id={g.id} name={g.name} size={44} />
          <View style={{ flex: 1, gap: 2 }}>
            <T size={17} weight="semibold" lines={1}>{g.name}</T>
            <T size={13} tone="#808080">{g.members} {g.members === 1 ? "member" : "members"}</T>
          </View>
          <ChevronRight size={18} color={color.grey} />
        </View>
        {ch ? (
          <View style={{ backgroundColor: color.field, borderRadius: 16, padding: 14, gap: 10 }}>
            <T size={10} weight="semibold" tone={color.grey}>{upcoming ? "NEXT CHALLENGE" : "CURRENT CHALLENGE"}</T>
            <T size={15} weight="medium" tone={color.text}>{ch.title}</T>
            {upcoming ? (
              <T size={12} tone={color.secondary}>Starts {new Date(ch.start_date + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" })}</T>
            ) : (
              <>
                <Bar value={mine ? mine.done / Math.max(1, mine.needed) : 0} />
                <View style={{ flexDirection: "row" }}>
                  <T size={12} weight="medium" tone={color.secondary} style={{ flex: 1 }}>You: {mine?.done ?? 0} of {mine?.needed ?? ch.target} {unit}</T>
                  <T size={12} tone={color.grey}>{groupShare(standings)}% as a group</T>
                </View>
              </>
            )}
          </View>
        ) : null}
        <AvatarStack people={g.people} />
      </Card>
    </Pressable>
  );
}

function NewGroupSheet({ visible, onClose, onCreated }: { visible: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const submit = async () => {
    setBusy(true); setErr(null);
    try {
      const id = await createGroup(name, about);
      setName(""); setAbout("");
      onCreated(id);
    } catch (e) { setErr(e instanceof Error ? e.message : "Couldn't create the group."); } finally { setBusy(false); }
  };
  return (
    <Sheet visible={visible} onClose={onClose} gap={20}>
      <SheetHead title="New group" onClose={onClose} />
      <Field label="Group name" value={name} onChangeText={setName} placeholder="Sunday Fellowship" autoFocus maxLength={80} returnKeyType="next" />
      <Field label="What it's for (optional)" value={about} onChangeText={setAbout} placeholder="Our Wednesday Bible study" maxLength={500} />
      <ErrorLine text={err} />
      <SheetButton label="Create group" onPress={submit} busy={busy} disabled={!name.trim()} />
      <T size={12} tone={color.grey} style={{ textAlign: "center" }}>You can invite people once it exists.</T>
    </Sheet>
  );
}

function AddFriendsSheet({ visible, onClose, onDone, code }: { visible: boolean; onClose: () => void; onDone: () => void; code: string | null }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const reset = () => { setEmail(""); setMatches(null); setErr(null); setNote(null); };

  const search = async () => {
    setBusy(true); setErr(null); setNote(null);
    try {
      const m = await findByEmail(email);
      setMatches(m);
      if (!m.length) setNote("No one on Scriptr with that email (or they've turned off being found). Send them your invite link instead.");
    } catch (e) { setErr(e instanceof Error ? e.message : "Couldn't search."); } finally { setBusy(false); }
  };
  const add = async (m: Match) => {
    setBusy(true); setErr(null);
    try {
      const r = await requestFriend(m.id);
      setNote(r === "accepted" ? `You and ${firstName(m.full_name)} are now friends.` : `Request sent to ${firstName(m.full_name)}.`);
      setMatches(null); setEmail("");
      onDone();
    } catch (e) { setErr(e instanceof Error ? e.message : "Couldn't send the request."); } finally { setBusy(false); }
  };
  const shareLink = () => {
    if (!code) return;
    Share.share({ message: `Add me on Scriptr so we can keep each other going: ${inviteLink("friend", code)}` });
  };

  return (
    <Sheet visible={visible} onClose={() => { reset(); onClose(); }} gap={20}>
      <SheetHead title="Add friends" onClose={() => { reset(); onClose(); }} />
      <Pressable accessibilityRole="button" onPress={() => { reset(); onClose(); router.push("/find-friends"); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 16, borderRadius: 18, backgroundColor: color.accentSoft, opacity: pressed ? 0.8 : 1 })}>
        <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: color.surface, alignItems: "center", justifyContent: "center" }}><BookUser size={19} color={color.accent} /></View>
        <View style={{ flex: 1, gap: 2 }}>
          <T size={14} weight="semibold" tone={color.text}>Find friends in your contacts</T>
          <T size={12} tone={color.secondary}>See who already uses Scriptr</T>
        </View>
        <ChevronRight size={17} color={color.accent} />
      </Pressable>
      <Field label="Their email" value={email} onChangeText={(t) => { setEmail(t); setMatches(null); }} placeholder="name@email.com" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} returnKeyType="search" onSubmitEditing={search} />
      {matches?.map((m) => (
        <View key={m.id} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Avatar id={m.id} name={m.full_name} size={38} />
          <T size={15} weight="medium" style={{ flex: 1 }} lines={1}>{m.full_name}</T>
          {m.relation === "none" || m.relation === "incoming" ? (
            <Pressable onPress={() => add(m)} style={{ backgroundColor: color.inverse, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 }}>
              <T size={13} weight="semibold" tone="#fff">{m.relation === "incoming" ? "Accept" : "Add"}</T>
            </Pressable>
          ) : <T size={13} tone={color.grey}>{m.relation === "friend" ? "Friends" : "Requested"}</T>}
        </View>
      ))}
      <View style={{ backgroundColor: color.field, borderRadius: 18 }}>
        <Pressable onPress={shareLink} disabled={!code} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16 }}>
          <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: color.surface, alignItems: "center", justifyContent: "center" }}><Link2 size={19} color={color.icon} /></View>
          <View style={{ flex: 1, gap: 2 }}>
            <T size={14} weight="medium" tone={color.text}>Share an invite link</T>
            <T size={12} tone={color.grey}>Anyone with the link can add you</T>
          </View>
          <ChevronRight size={17} color={color.grey} />
        </Pressable>
      </View>
      <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
        <Lock size={16} color={color.grey} />
        <T size={12} tone={color.grey} style={{ flex: 1, lineHeight: 18 }}>They see your streak, your week and your badges — never your notes.</T>
      </View>
      <ErrorLine text={err} />
      {note ? <T size={13} tone={color.secondary}>{note}</T> : null}
      <SheetButton label="Find them" onPress={search} busy={busy} disabled={!email.trim()} />
    </Sheet>
  );
}

function JoinSheet({ visible, onClose, onJoined }: { visible: boolean; onClose: () => void; onJoined: (groupId: string | null) => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // Accept a pasted link too: take the last path segment.
  const clean = code.trim().split("/").filter(Boolean).pop() ?? "";
  const isFriend = /\/invite\//.test(code);
  const submit = async () => {
    setBusy(true); setErr(null);
    try {
      if (isFriend) { await addFriendByCode(clean); setCode(""); onJoined(null); }
      else { const id = await joinGroup(clean); setCode(""); onJoined(id); }
    } catch (e) { setErr(e instanceof Error ? e.message : "That code didn't work."); } finally { setBusy(false); }
  };
  return (
    <Sheet visible={visible} onClose={onClose} gap={20}>
      <SheetHead title="Join with a code" onClose={onClose} left={<View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: color.accentSoft, alignItems: "center", justifyContent: "center" }}><Ticket size={20} color={color.coral} /></View>} />
      <Field label="Invite code or link" value={code} onChangeText={setCode} placeholder="ABCD1234" autoCapitalize="characters" autoCorrect={false} autoFocus onSubmitEditing={submit} />
      <ErrorLine text={err} />
      <SheetButton label={isFriend ? "Add friend" : "Join group"} onPress={submit} busy={busy} disabled={!clean} />
    </Sheet>
  );
}

function RequestsSheet({ visible, onClose, onChanged, incoming, unread, onNotifications }: { visible: boolean; onClose: () => void; onChanged: () => void; incoming: Friend[]; unread: number; onNotifications: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const respond = async (f: Friend, accept: boolean) => {
    setBusy(f.id);
    try { await respondFriend(f.id, accept); onChanged(); } catch (e) { Alert.alert("Couldn't do that", e instanceof Error ? e.message : ""); } finally { setBusy(null); }
  };
  return (
    <Sheet visible={visible} onClose={onClose} gap={18}>
      <SheetHead title="Requests" onClose={onClose} />
      {unread ? (
        <Pressable accessibilityRole="button" onPress={onNotifications} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 16, backgroundColor: color.accentSoft, opacity: pressed ? 0.6 : 1 })}>
          <Heart size={18} color={color.accent} fill={color.accent} />
          <T size={15} weight="medium" style={{ flex: 1 }}>{unread === 1 ? "1 new encouragement" : `${unread} new encouragements`}</T>
          <ChevronRight size={18} color={color.secondary} />
        </Pressable>
      ) : null}
      {!incoming.length && !unread ? <T size={14} tone={color.secondary}>No friend requests. Encouragements are in Notifications on Home.</T> : null}
      {incoming.map((f) => (
        <View key={f.id} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Avatar id={f.id} name={f.full_name} />
          <View style={{ flex: 1 }}>
            <T size={15} weight="medium" lines={1}>{f.full_name}</T>
            <T size={12} tone={color.grey}>Wants to be friends</T>
          </View>
          <Pressable disabled={busy === f.id} onPress={() => respond(f, false)} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: color.sunken }}>
            <T size={13} weight="semibold" tone={color.secondary}>Decline</T>
          </Pressable>
          <Pressable disabled={busy === f.id} onPress={() => respond(f, true)} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: color.inverse }}>
            <T size={13} weight="semibold" tone="#fff">Accept</T>
          </Pressable>
        </View>
      ))}
    </Sheet>
  );
}

const PRESETS = ["Praying for you today", "Strong week", "Glad you are back", "Keep going", "That note helped me"];

function EncourageSheet({ friend, progress, onClose }: { friend: Friend | null; progress: Community | null | undefined; onClose: () => void }) {
  const [preset, setPreset] = useState(PRESETS[0]);
  const [line, setLine] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const shown = friend; // keep content while the sheet animates out
  const p = shown ? progress?.progress[shown.id] : undefined;
  const sub = p ? [weekCaption(p), p.progress.streak.status === "done" && !/wrote today/i.test(weekCaption(p)) ? "wrote today" : null].filter(Boolean).join(" · ") : "";
  const close = () => { setLine(""); setErr(null); setSent(false); setPreset(PRESETS[0]); onClose(); };
  const send = async () => {
    if (!shown) return;
    setBusy(true); setErr(null);
    try { await sendEncouragement(shown.id, line.trim() || preset); setSent(true); setTimeout(close, 900); }
    catch (e) { setErr(e instanceof Error ? e.message : "Couldn't send it."); } finally { setBusy(false); }
  };
  if (!shown) return <Sheet visible={false} onClose={close}><View /></Sheet>;
  const name = firstName(shown.full_name);
  return (
    <Sheet visible={!!friend} onClose={close} gap={20}>
      <SheetHead title={`Encourage ${name}`} sub={sub} onClose={close} left={<Avatar id={shown.id} name={shown.full_name} size={44} />} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {PRESETS.map((x) => <ChoiceChip key={x} label={x} selected={!line.trim() && preset === x} onPress={() => { setPreset(x); setLine(""); }} />)}
      </View>
      <Field label="Or say it your way" value={line} onChangeText={setLine} placeholder="Add a line…" maxLength={140} />
      <ErrorLine text={err} />
      <SheetButton label={sent ? "Sent" : "Send encouragement"} onPress={send} busy={busy} disabled={sent} />
      <T size={12} tone={color.grey} style={{ textAlign: "center", lineHeight: 18 }}>It arrives as a single nudge, not a chat. {name} cannot reply here.</T>
    </Sheet>
  );
}
