import { parsePhoneNumberFromString } from "libphonenumber-js";

/** Parses a phone typed by staff or customers. Local numbers default to Curaçao (+599). */
export function toE164(input: string | null | undefined): string | null {
  const raw = (input ?? "").trim();
  if (!raw) return null;
  const parsed = parsePhoneNumberFromString(raw, "CW");
  if (!parsed || !parsed.isValid()) return null;
  return parsed.number;
}

export function formatPhone(e164: string | null | undefined): string {
  if (!e164) return "—";
  const parsed = parsePhoneNumberFromString(e164);
  return parsed ? parsed.formatInternational() : e164;
}

/** wa.me link with a prefilled text (manual WhatsApp fallback, no API involved). */
export function whatsappLink(e164: string, text: string): string {
  return `https://wa.me/${e164.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}
