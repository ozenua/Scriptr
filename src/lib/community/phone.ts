import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/min";

/**
 * Normalise a phone number to E.164 ("+2348012345678"). Numbers written without
 * a country code ("0801 234 5678") are read using `defaultCountry`, usually the
 * country of the user's own number. Returns null if it isn't a valid number.
 */
export function toE164(input: string, defaultCountry?: CountryCode | null): string | null {
  const raw = input.trim().replace(/^00/, "+");
  if (!raw) return null;
  const p = parsePhoneNumberFromString(raw, defaultCountry ?? undefined);
  return p && p.isValid() ? p.number : null;
}

export function countryOf(e164: string | null | undefined): CountryCode | null {
  if (!e164) return null;
  return parsePhoneNumberFromString(e164)?.country ?? null;
}

/** "+2348012345678" → "+234 801 234 5678" */
export function formatPhone(e164: string) {
  return parsePhoneNumberFromString(e164)?.formatInternational() ?? e164;
}
