export const TIME_ZONE = "America/Curacao";
export const CURRENCY = "XCG";

/** Formats an XCG amount as "XCG 1,234.50". Intl support for XCG is uneven, so we format it ourselves. */
export function formatMoney(value: number | string | null | undefined): string {
  const n = typeof value === "string" ? Number(value) : (value ?? 0);
  const safe = Number.isFinite(n) ? n : 0;
  return `${CURRENCY} ${safe.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatNumber(value: number | string | null | undefined): string {
  const n = typeof value === "string" ? Number(value) : (value ?? 0);
  return (Number.isFinite(n) ? n : 0).toLocaleString("en-US");
}

/** Intl does not know Papiamentu; Dutch date conventions are the closest match. */
function intlLocale(locale: string) {
  return locale === "pap" ? "nl-CW" : locale === "es" ? "es-419" : locale === "nl" ? "nl-NL" : "en-US";
}

export function formatDateTime(iso: string | null | undefined, locale: string): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat(intlLocale(locale), {
    timeZone: TIME_ZONE,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}

export function formatDate(iso: string | null | undefined, locale: string): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat(intlLocale(locale), { timeZone: TIME_ZONE, dateStyle: "medium" }).format(
    new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso),
  );
}

/** Zero-padded ticket number. Never shows 007 as 7. */
export function formatTicketNumber(n: number, digits: number): string {
  return String(n).padStart(digits, "0");
}

/** Masks a phone for display on tickets: +59995123456 -> +599 9•••• 3456 */
export function maskPhone(e164: string): string {
  if (e164.length < 8) return e164;
  return `${e164.slice(0, 4)} ${e164.slice(4, 5)}•••• ${e164.slice(-4)}`;
}
