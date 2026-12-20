export const locales = ["pap", "nl", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "pap";
export const LOCALE_COOKIE = "NEXT_LOCALE";

export const localeNames: Record<Locale, string> = {
  pap: "Papiamentu",
  nl: "Nederlands",
  en: "English",
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (locales as readonly string[]).includes(value);
}
