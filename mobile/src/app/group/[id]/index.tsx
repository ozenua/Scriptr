import { useLocalSearchParams, useRouter } from "expo-router";
import { ChevronLeft, ChevronRight, Flag, Link2, LogOut, MoreVertical, Pencil, Plus, RefreshCw, Trash2, UserMinus, Shield } from "lucide-react-native";
import { useState } from "react";
import { Alert, Pressable, Share, View } from "react-native";
import { Avatar, AvatarStack, Bar, ChoiceChip, ErrorLine, Field, SheetButton, SheetHead } from "~/components/community";
import { confirmBlock, ReportSheet } from "~/components/safety";
import { Screen } from "~/components/screen";
import { Sheet, SheetRow } from "~/components/sheet";
import { Card, Loading, T } from "~/components/ui";
import {
  challengeStatus, createChallenge, deleteChallenge, deleteGroup, describeChallenge, firstName, groupShare, inviteLink, KIND_LABEL, leaveGroup,
  loadGroup, newGroupCode, removeMember, scoreChallenge, setMemberRole, updateGroup,
  type Challenge, type ChallengeKind, type GroupDetail, type GroupMember, type ReportTarget,
} from "~/lib/community";
import { localISO } from "~/lib/notes";
import { useLoad } from "~/lib/use-load";
import { color } from "~/theme";

type Open = null | "menu" | "members" | "challenge" | "rename" | "invite";

const ago = (iso: string) => {
  const d = Math.floor((Date.now() - Date.parse(iso)) / 864e5);
  return d <= 0 ? "today" : d < 7 ? `${d}d` : d < 60 ? `${Math.floor(d / 7)}w` : `${Math.floor(d / 30)}mo`;
};

export default function GroupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { data, error, refreshing, refresh } = useLoad(() => loadGroup(id), [id]);
  const [open, setOpen] = useState<Open>(null);
  const [allMembers, setAllMembers] = useState(false);
  const close = () => setOpen(null);
  const [report, setReport] = useState<ReportTarget | null>(null);
  // A sheet can't open while another is still closing on iOS.
  const reportAfter = (t: ReportTarget) => { setOpen(null); setTimeout(() => setReport(t), 280); };

  if (!data) {
    return (
      <Screen tabBar={false}>
        <Back onPress={() => router.back()} />
        {error ? <T tone={color.danger}>{error}</T> : data === null && !refreshing ? <Loading /> : <Loading />}
      </Screen>
    );
  }
  const g = data;
  const me = g.members.find((m) => m.user_id === g.me);
  const canManage = me?.role === "owner" || me?.role === "admin";
  const isOwner = me?.role === "owner";
  const current = g.challenges.find((c) => challengeStatus(c, g.today) === "active") ?? g.challenges.find((c) => challengeStatus(c, g.today) === "upcoming");
  const past = g.challenges.filter((c) => c !== current && challengeStatus(c, g.today) === "finished");
  const since = new Date(g.group.created_at).toLocaleDateString(undefined, { month: "long", ...(new Date(g.group.created_at).getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) });

  const confirm = (title: string, body: string, action: string, run: () => Promise<unknown>, after?: () => void) =>
    Alert.alert(title, body, [{ text: "Cancel", style: "cancel" }, {
      text: action, style: "destructive",
      onPress: async () => { try { await run(); after ? after() : refresh(); } catch (e) { Alert.alert("Couldn't do that", e instanceof Error ? e.message : ""); } },
    }]);

  return (
    <Screen tabBar={false} refreshing={refreshing} onRefresh={refresh}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 14 }}>
        <Back onPress={() => router.back()} />
        <View style={{ flex: 1 }} />
        <Pressable accessibilityRole="button" accessibilityLabel="Group options" hitSlop={10} onPress={() => setOpen("menu")}>
          <MoreVertical size={20} color={color.icon} />
        </Pressable>
      </View>

      <View style={{ gap: 18 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <Avatar id={g.group.id} name={g.group.name} size={56} />
          <View style={{ flex: 1, gap: 3 }}>
            <T size={24} weight="bold">{g.group.name}</T>
            <T size={13} tone="#808080">{g.members.length} {g.members.length === 1 ? "member" : "members"} · since {since}</T>
          </View>
        </View>
        {g.group.description ? <T size={14} tone={color.secondary} style={{ marginTop: -6 }}>{g.group.description}</T> : null}

        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Pressable style={{ flex: 1 }} onPress={() => setOpen("members")} accessibilityLabel="See members">
            <AvatarStack people={g.members} max={5} />
          </Pressable>
          <Pressable onPress={() => setOpen("invite")} style={{ flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: color.inverse, borderRadius: 18, paddingLeft: 14, paddingRight: 16, paddingVertical: 10 }}>
            <Link2 size={16} color="#fff" />
            <T size={14} weight="semibold" tone="#fff">Invite</T>
          </Pressable>
        </View>

        <T size={11} weight="semibold" tone={color.grey}>{current && challengeStatus(current, g.today) === "upcoming" ? "NEXT CHALLENGE" : "CURRENT CHALLENGE"}</T>
        {current ? (
          <ChallengeCard g={g} c={current} all={allMembers} onAll={() => setAllMembers((v) => !v)}
            onDelete={canManage || current.created_by === g.me ? () => confirm("Delete this challenge?", "Everyone's progress toward it disappears. Their notes stay.", "Delete", () => deleteChallenge(current.id)) : undefined} />
        ) : (
          <Card style={{ padding: 20, gap: 12 }}>
            <T size={14} tone={color.secondary}>No challenge running. Set a shared goal to keep each other going.</T>
            {canManage ? <SheetButton label="Start a challenge" onPress={() => setOpen("challenge")} /> : null}
          </Card>
        )}
        {current && canManage ? (
          <Pressable onPress={() => setOpen("challenge")} style={{ flexDirection: "row", gap: 6, alignItems: "center", alignSelf: "flex-start", marginTop: -6 }}>
            <Plus size={15} color={color.accent} />
            <T size={13} weight="semibold" tone={color.accent}>New challenge</T>
          </Pressable>
        ) : null}
        {past.length ? <T size={12} tone={color.grey}>Finished: {past.slice(0, 3).map((c) => c.title).join(" · ")}</T> : null}

        <T size={11} weight="semibold" tone={color.grey}>SHARED WITH THE GROUP</T>
        {g.notes.length ? (
          <View style={{ gap: 12 }}>
            {g.notes.map((n) => (
              <Pressable key={n.note_id} onPress={() => router.push(`/group/${g.group.id}/note/${n.note_id}`)} style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
                <Card style={{ padding: 18, gap: 10, borderRadius: 20 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Avatar id={n.author_id} name={n.author_name} size={22} />
                    <T size={12} weight="medium" tone="#808080" style={{ flex: 1 }}>{n.author_id === g.me ? "You" : firstName(n.author_name)} shared</T>
                    <T size={12} tone={color.muted}>{ago(n.shared_at)}</T>
                  </View>
                  <T size={16} weight="semibold">{n.title || "Untitled"}</T>
                  {n.excerpt ? <T size={14} tone={color.secondary} lines={2} style={{ lineHeight: 21 }}>{n.excerpt}</T> : null}
                </Card>
              </Pressable>
            ))}
          </View>
        ) : (
          <T size={14} tone={color.secondary}>Nothing shared yet. Open one of your notes and choose Share with a group.</T>
        )}
      </View>

      <Sheet visible={open === "menu"} onClose={close} gap={4}>
        <SheetHead title={g.group.name} onClose={close} />
        {canManage ? <SheetRow icon={<Pencil size={19} color={color.icon} />} label="Rename group" chevron={false} onPress={() => setOpen("rename")} /> : null}
        <SheetRow icon={<Link2 size={19} color={color.icon} />} label="Invite people" chevron={false} onPress={() => setOpen("invite")} />
        {!isOwner ? (
          <SheetRow icon={<LogOut size={19} color={color.danger} />} label="Leave group" tone={color.danger} chevron={false}
            onPress={() => { close(); confirm("Leave this group?", "Notes you shared here are unshared.", "Leave", () => leaveGroup(g.group.id), () => router.back()); }} />
        ) : (
          <SheetRow icon={<Trash2 size={19} color={color.danger} />} label="Delete group" tone={color.danger} chevron={false}
            onPress={() => { close(); confirm("Delete this group?", "It's removed for everyone, with its challenges. Everyone's notes stay in their own accounts.", "Delete", () => deleteGroup(g.group.id), () => router.back()); }} />
        )}
        {!isOwner ? (
          <SheetRow icon={<Flag size={19} color={color.icon} />} label="Report group" chevron={false} onPress={() => reportAfter({ kind: "group", id: g.group.id, name: g.group.name })} />
        ) : null}
      </Sheet>

      <MembersSheet visible={open === "members"} onClose={close} g={g} canManage={canManage} isOwner={isOwner} confirm={confirm} onChanged={refresh}
        onReport={(m) => reportAfter({ kind: "person", id: m.user_id, group: g.group.id, name: m.full_name })} />
      <ReportSheet target={report} onClose={() => setReport(null)} />
      <InviteSheet visible={open === "invite"} onClose={close} g={g} canManage={canManage} onChanged={refresh} />
      <RenameSheet visible={open === "rename"} onClose={close} g={g} onSaved={() => { close(); refresh(); }} />
      <NewChallengeSheet visible={open === "challenge"} onClose={close} groupId={g.group.id} onCreated={() => { close(); refresh(); }} />
    </Screen>
  );
}

function Back({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onPress} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: color.surface, alignItems: "center", justifyContent: "center" }}>
      <ChevronLeft size={20} color={color.ink} />
    </Pressable>
  );
}

function ChallengeCard({ g, c, all, onAll, onDelete }: { g: GroupDetail; c: Challenge; all: boolean; onAll: () => void; onDelete?: () => void }) {
  const upcoming = challengeStatus(c, g.today) === "upcoming";
  const standings = g.members.map((m) => ({ m, s: scoreChallenge(c, m.user_id, g.progress[m.user_id]?.days ?? [], g.today) }));
  // You first, then everyone else in join order. Never ranked.
  const ordered = [...standings.filter((x) => x.m.user_id === g.me), ...standings.filter((x) => x.m.user_id !== g.me)];
  const shown = all ? ordered : ordered.slice(0, 4);
  const done = standings.reduce((t, x) => t + x.s.done, 0);
  const needed = standings.reduce((t, x) => t + x.s.needed, 0);
  const daysLeft = Math.round((Date.parse(c.end_date) - Date.parse(g.today)) / 864e5) + 1;
  const unit = c.kind === "notes" ? "notes" : c.kind === "weekly_days" ? "weeks" : "days";
  return (
    <Card style={{ padding: 20, gap: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <T size={18} weight="semibold" style={{ flex: 1 }}>{c.title}</T>
        <View style={{ backgroundColor: color.accentSoft, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5 }}>
          <T size={12} weight="semibold" tone={color.accent}>
            {upcoming ? `Starts ${new Date(c.start_date + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" })}` : `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left`}
          </T>
        </View>
      </View>
      <T size={13} tone={color.secondary} style={{ marginTop: -8 }}>{describeChallenge(c)}</T>
      {!upcoming ? (
        <View style={{ gap: 8 }}>
          <Bar value={needed ? done / needed : 0} />
          <View style={{ flexDirection: "row" }}>
            <T size={12} weight="medium" tone={color.secondary} style={{ flex: 1 }}>{done} of {needed} {unit}, together</T>
            <T size={12} weight="semibold" tone={color.secondary}>{groupShare(standings.map((x) => x.s))}%</T>
          </View>
        </View>
      ) : null}
      <View style={{ height: 1, backgroundColor: color.sunken }} />
      <View style={{ gap: 14 }}>
        {shown.map(({ m, s }) => {
          const you = m.user_id === g.me;
          return (
            <View key={m.user_id} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Avatar id={m.user_id} name={m.full_name} size={28} />
              <T size={14} weight={you ? "semibold" : "medium"} tone={you ? color.ink : "#333"} lines={1} style={{ width: 96 }}>{you ? "You" : m.full_name}</T>
              <View style={{ flex: 1 }}><PersonBar value={s.needed ? s.done / s.needed : 0} you={you} /></View>
              <T size={12} weight="medium" tone="#808080" style={{ width: 40, textAlign: "right" }}>{s.done}/{s.needed}</T>
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        {ordered.length > 4 ? (
          <Pressable onPress={onAll} style={{ flexDirection: "row", alignItems: "center", gap: 4, flex: 1 }}>
            <T size={13} weight="semibold" tone={color.accent}>{all ? "Show fewer" : `All ${ordered.length} members`}</T>
            <ChevronRight size={14} color={color.accent} />
          </Pressable>
        ) : <View style={{ flex: 1 }} />}
        {onDelete ? <Pressable onPress={onDelete} hitSlop={8}><T size={13} tone={color.grey}>Delete</T></Pressable> : null}
      </View>
    </Card>
  );
}

/** Your bar is coral; everyone else's is grey, so nobody reads it as a ranking. */
function PersonBar({ value, you }: { value: number; you: boolean }) {
  if (you) return <Bar value={value} />;
  const pct = Math.max(0, Math.min(1, value));
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: color.hairline, overflow: "hidden" }}>
      <View style={{ width: `${pct * 100}%`, height: 8, borderRadius: 4, backgroundColor: "#c4c4c4" }} />
    </View>
  );
}

function MembersSheet({ visible, onClose, g, canManage, isOwner, confirm, onChanged, onReport }: {
  visible: boolean; onClose: () => void; g: GroupDetail; canManage: boolean; isOwner: boolean; onChanged: () => void; onReport: (m: GroupMember) => void;
  confirm: (title: string, body: string, action: string, run: () => Promise<unknown>) => void;
}) {
  const role = (m: GroupMember) => (m.role === "owner" ? "Owner" : m.role === "admin" ? "Admin" : null);
  const options = (m: GroupMember) => {
    const name = firstName(m.full_name);
    const buttons: { text: string; style?: "cancel" | "destructive"; onPress?: () => void }[] = [];
    if (isOwner && m.role !== "owner") {
      buttons.push({
        text: m.role === "admin" ? "Make member" : "Make admin",
        onPress: async () => { try { await setMemberRole(g.group.id, m.user_id, m.role === "admin" ? "member" : "admin"); onChanged(); } catch (e) { Alert.alert("Couldn't do that", e instanceof Error ? e.message : ""); } },
      });
    }
    if (canManage && m.role !== "owner" && (isOwner || m.role === "member")) {
      buttons.push({ text: `Remove ${name}`, style: "destructive", onPress: () => confirm(`Remove ${name}?`, "Notes they shared here are unshared.", "Remove", () => removeMember(g.group.id, m.user_id)) });
    }
    buttons.push({ text: `Report ${name}`, onPress: () => onReport(m) });
    buttons.push({ text: `Block ${name}`, style: "destructive", onPress: () => confirmBlock(m.user_id, m.full_name, onChanged) });
    Alert.alert(m.full_name, undefined, [...buttons, { text: "Cancel", style: "cancel" }]);
  };
  return (
    <Sheet visible={visible} onClose={onClose} gap={14}>
      <SheetHead title={`${g.members.length} ${g.members.length === 1 ? "member" : "members"}`} onClose={onClose} />
      {g.members.map((m) => (
        <Pressable key={m.user_id} disabled={m.user_id === g.me} onPress={() => options(m)} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Avatar id={m.user_id} name={m.full_name} size={36} />
          <T size={15} weight="medium" style={{ flex: 1 }} lines={1}>{m.user_id === g.me ? `${m.full_name} (you)` : m.full_name}</T>
          {role(m) ? <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}><Shield size={13} color={color.grey} /><T size={12} tone={color.grey}>{role(m)}</T></View> : null}
          {canManage && m.user_id !== g.me && m.role !== "owner" ? <UserMinus size={16} color={color.muted} /> : null}
        </Pressable>
      ))}
      <T size={12} tone={color.grey}>Members see each other's names, weeks and challenge progress. Never notes, unless someone shares one here.</T>
    </Sheet>
  );
}

function InviteSheet({ visible, onClose, g, canManage, onChanged }: { visible: boolean; onClose: () => void; g: GroupDetail; canManage: boolean; onChanged: () => void }) {
  const code = g.group.invite_code;
  const link = inviteLink("group", code);
  const share = () => Share.share({ message: `Join "${g.group.name}" on Scriptr: ${link}` });
  const reset = () => Alert.alert("Make a new code?", "The old link and code stop working.", [{ text: "Cancel", style: "cancel" }, {
    text: "New code", onPress: async () => { try { await newGroupCode(g.group.id); onChanged(); } catch (e) { Alert.alert("Couldn't do that", e instanceof Error ? e.message : ""); } },
  }]);
  return (
    <Sheet visible={visible} onClose={onClose} gap={20}>
      <SheetHead title="Invite people" onClose={onClose} />
      <View style={{ backgroundColor: color.field, borderRadius: 18, padding: 18, alignItems: "center", gap: 6 }}>
        <T size={12} weight="medium" tone={color.secondary}>Invite code</T>
        <T size={30} weight="bold" style={{ letterSpacing: 3 }}>{code}</T>
        <T size={12} tone={color.grey} style={{ textAlign: "center" }}>They can enter it in Community › Join a group, or open the link.</T>
      </View>
      <SheetButton label="Share invite link" onPress={share} />
      {canManage ? (
        <Pressable onPress={reset} style={{ flexDirection: "row", gap: 6, alignItems: "center", alignSelf: "center" }}>
          <RefreshCw size={14} color={color.secondary} />
          <T size={13} weight="medium" tone={color.secondary}>Make a new code</T>
        </Pressable>
      ) : null}
    </Sheet>
  );
}

function RenameSheet({ visible, onClose, g, onSaved }: { visible: boolean; onClose: () => void; g: GroupDetail; onSaved: () => void }) {
  const [name, setName] = useState(g.group.name);
  const [about, setAbout] = useState(g.group.description ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    setBusy(true); setErr(null);
    try { await updateGroup(g.group.id, name, about); onSaved(); } catch (e) { setErr(e instanceof Error ? e.message : "Couldn't save."); } finally { setBusy(false); }
  };
  return (
    <Sheet visible={visible} onClose={onClose} gap={20}>
      <SheetHead title="Rename group" onClose={onClose} />
      <Field label="Group name" value={name} onChangeText={setName} maxLength={80} />
      <Field label="What it's for" value={about} onChangeText={setAbout} maxLength={500} />
      <ErrorLine text={err} />
      <SheetButton label="Save" onPress={save} busy={busy} disabled={!name.trim()} />
    </Sheet>
  );
}

const addDaysISO = (iso: string, n: number) => { const d = new Date(iso + "T00:00:00"); d.setDate(d.getDate() + n); return localISO(d); };
const LENGTHS = [{ label: "1 week", days: 7 }, { label: "2 weeks", days: 14 }, { label: "4 weeks", days: 28 }, { label: "30 days", days: 30 }];

function NewChallengeSheet({ visible, onClose, groupId, onCreated }: { visible: boolean; onClose: () => void; groupId: string; onCreated: () => void }) {
  const [kind, setKind] = useState<ChallengeKind>("weekly_days");
  const [target, setTarget] = useState("5");
  const [length, setLength] = useState(28);
  const [startNext, setStartNext] = useState(false);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const today = localISO();
  const start = startNext ? addDaysISO(today, ((8 - new Date().getDay()) % 7) || 7) : today;
  const end = addDaysISO(start, length - 1);
  const n = Number(target) || 0;
  const auto = describeChallenge({ kind, target: n || 1, start_date: start, end_date: end });
  const submit = async () => {
    setBusy(true); setErr(null);
    try { await createChallenge(groupId, { title: title.trim() || auto, kind, target: n, start, end }); setTitle(""); onCreated(); }
    catch (e) { setErr(e instanceof Error ? e.message : "Couldn't create it."); } finally { setBusy(false); }
  };
  return (
    <Sheet visible={visible} onClose={onClose} gap={18}>
      <SheetHead title="New challenge" onClose={onClose} />
      <View style={{ gap: 10 }}>
        <T size={12} weight="medium" tone={color.secondary}>Goal</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {(Object.keys(KIND_LABEL) as ChallengeKind[]).map((k) => (
            <ChoiceChip key={k} label={KIND_LABEL[k]} selected={kind === k} onPress={() => { setKind(k); setTarget(k === "weekly_days" ? "5" : k === "notes" ? "10" : "20"); }} />
          ))}
        </View>
      </View>
      <Field label={kind === "weekly_days" ? "Days each week (1–7)" : kind === "notes" ? "Notes to write" : "Days to show up"} value={target} onChangeText={(t) => setTarget(t.replace(/\D/g, ""))} keyboardType="number-pad" maxLength={4} />
      <View style={{ gap: 10 }}>
        <T size={12} weight="medium" tone={color.secondary}>How long</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {LENGTHS.map((l) => <ChoiceChip key={l.days} label={l.label} selected={length === l.days} onPress={() => setLength(l.days)} />)}
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <ChoiceChip label="Start today" selected={!startNext} onPress={() => setStartNext(false)} />
          <ChoiceChip label="Start next Monday" selected={startNext} onPress={() => setStartNext(true)} />
        </View>
      </View>
      <Field label="Name (optional)" value={title} onChangeText={setTitle} placeholder={auto} maxLength={100} />
      <ErrorLine text={err} />
      <SheetButton label="Start challenge" onPress={submit} busy={busy} disabled={!n} />
      <T size={12} tone={color.grey} style={{ textAlign: "center" }}>Progress counts from your notes. Nobody is ranked.</T>
    </Sheet>
  );
}
