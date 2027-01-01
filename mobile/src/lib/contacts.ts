import { Contact, ContactField, requestPermissionsAsync } from "expo-contacts";
import { supabase } from "./supabase";
import type { Match } from "./community";

/** One-digit and two-digit country calling codes; every other code has three digits (ITU zones). */
const ONE = new Set(["1", "7"]);
const TWO = new Set([
  "20", "27", "30", "31", "32", "33", "34", "36", "39", "40", "41", "43", "44", "45", "46", "47", "48", "49",
  "51", "52", "53", "54", "55", "56", "57", "58", "60", "61", "62", "63", "64", "65", "66",
  "81", "82", "84", "86", "90", "91", "92", "93", "94", "95", "98",
]);

/** The calling code of a +E.164 number: "+2348012345678" → "234". */
export function callingCode(e164: string | null | undefined) {
  const d = (e164 ?? "").replace(/^\+/, "");
  if (!/^\d{8,15}$/.test(d)) return null;
  if (ONE.has(d[0]!)) return d[0]!;
  if (TWO.has(d.slice(0, 2))) return d.slice(0, 2);
  return d.slice(0, 3);
}

/**
 * A contact's number as +E.164, the form profiles store. Local numbers ("0801 234 5678")
 * take the country code of your own phone; without one, only international numbers match.
 */
export function toE164(raw: string, cc: string | null) {
  let n = raw.replace(/[^\d+]/g, "");
  if (n.startsWith("00")) n = "+" + n.slice(2);
  if (n.startsWith("+")) return /^\+[1-9]\d{7,14}$/.test(n) ? n : null;
  if (!cc) return null;
  if (n.startsWith("0")) n = n.replace(/^0+/, "");
  else if (n.startsWith(cc) && n.length > cc.length + 7) return /^\d{8,15}$/.test(n) ? "+" + n : null; // already has the code, no "+"
  const e = `+${cc}${n}`;
  return /^\+[1-9]\d{7,14}$/.test(e) ? e : null;
}

export type ContactMatch = Match & { contactName: string };
export type ContactScan =
  | { status: "denied"; canAskAgain: boolean }
  | { status: "ok"; matches: ContactMatch[]; checked: number; limited: boolean };

/**
 * Ask for contacts, then check their numbers and emails against people on Scriptr who
 * allow being found that way. Nothing from the address book is saved, on the phone or
 * the server: the lookup compares and returns only the people who matched.
 */
export async function scanContacts(myPhone: string | null): Promise<ContactScan> {
  const perm = await requestPermissionsAsync();
  if (!perm.granted) return { status: "denied", canAskAgain: perm.canAskAgain };

  const cc = callingCode(myPhone);
  const people = await Contact.getAllDetails([ContactField.FULL_NAME, ContactField.PHONES, ContactField.EMAILS] as const);
  const nameFor = new Map<string, string>(); // phone or email → contact's name
  for (const p of people) {
    const name = (p.fullName ?? "").trim() || "Someone in your contacts";
    for (const ph of p.phones ?? []) {
      const e = ph.number ? toE164(ph.number, cc) : null;
      if (e && !nameFor.has(e)) nameFor.set(e, name);
    }
    for (const em of p.emails ?? []) {
      const e = em.address?.trim().toLowerCase();
      if (e && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && !nameFor.has(e)) nameFor.set(e, name);
    }
  }

  // The lookup takes 100 values at a time.
  const values = [...nameFor.keys()];
  const found = new Map<string, ContactMatch>();
  for (let i = 0; i < values.length; i += 100) {
    const chunk = values.slice(i, i + 100);
    const { data, error } = await supabase.rpc("find_people", {
      emails: chunk.filter((v) => v.includes("@")),
      phones: chunk.filter((v) => v.startsWith("+")),
    });
    if (error) throw new Error(error.message);
    for (const m of (data ?? []) as Match[]) {
      const key = m.matched_by === "email" ? m.matched_value.toLowerCase() : m.matched_value;
      if (!found.has(m.id)) found.set(m.id, { ...m, contactName: nameFor.get(key) ?? m.full_name });
    }
  }
  const order = { incoming: 0, none: 1, requested: 2, friend: 3 } as const;
  const matches = [...found.values()].sort((a, b) => order[a.relation] - order[b.relation] || a.full_name.localeCompare(b.full_name));
  return { status: "ok", matches, checked: people.length, limited: perm.accessPrivileges === "limited" };
}
