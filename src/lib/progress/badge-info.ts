import { RHYTHM_DAYS, type Badge, type Progress } from "./compute";

/** Badges in the same ladder share the part of their id before the last "-" (streak-7, streak-30…). */
export function familyOf(id: string) {
  return id.slice(0, id.lastIndexOf("-"));
}

/** Every tier in a badge's family, smallest target first. */
export function ladderFor(badges: Badge[], id: string) {
  const fam = familyOf(id);
  return badges.filter((b) => familyOf(b.id) === fam).sort((a, b) => a.target - b.target);
}

const COUNTS: Record<string, string[]> = {
  streak: [
    "Any day with a sermon note or a Bible study counts.",
    "Editing an older note counts for the day you edit it.",
    "A missed day ends the run, but your best streak is kept.",
  ],
  days: [
    "Every different day you write or edit a note counts once.",
    "Days don't need to be in a row. Rest days never take anything away.",
    "Deleting a note doesn't remove a day you already earned.",
  ],
  rhythm: [
    `A rhythm week is one with ${RHYTHM_DAYS} or more study days.`,
    "Weeks need to follow one another; a lighter week starts the count again.",
    "Your week starts on the day you chose in Settings.",
  ],
  notes: [
    "Every sermon note and Bible study you create counts.",
    "Notes in the trash still count. Deleting one never takes a badge away.",
    "Copies saved from a group count once, like any note you create.",
  ],
  sermons: ["Each sermon note you create counts.", "Recording a sermon starts a sermon note, so it counts too.", "Notes in the trash still count."],
  studies: ["Each Bible study you create counts.", "A study can be as short as one passage and a few lines.", "Notes in the trash still count."],
  refs: [
    "Each different passage you link in a note counts once.",
    "References are picked up as you type, like John 3:16 or Rom 8:28.",
    "Adding a scripture by hand from the side panel counts too.",
  ],
  books: [
    "A book counts once you link any passage from it.",
    "Book names can be written in full or short: Gen, 1 Cor, Ps.",
    "Removing a reference doesn't take away a book you've reached.",
  ],
};

export function whatCounts(id: string) {
  return COUNTS[familyOf(id)] ?? COUNTS.notes;
}

/** The left-hand caption under a badge's progress bar. */
export function progressCaption(b: Badge, p: Progress) {
  const fam = familyOf(b.id);
  const n = (v: number, one: string, many = one + "s") => `${v} ${v === 1 ? one : many}`;
  switch (fam) {
    case "streak":
      return `Best streak: ${n(p.streak.longest, "day")}`;
    case "days":
      return `Days you showed up: ${p.totals.activeDays}`;
    case "rhythm":
      return `Rhythm weeks in a row: ${b.earnedOn ? b.target : b.current}`;
    case "notes":
      return `Notes written: ${p.totals.notes}`;
    case "sermons":
      return `Sermon notes: ${p.totals.sermons}`;
    case "studies":
      return `Bible studies: ${p.totals.studies}`;
    case "refs":
      return `Scriptures linked: ${p.totals.scriptures}`;
    default:
      return `Books reached: ${b.current}`;
  }
}
