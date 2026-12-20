export const locales = ["pap", "es"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "pap";
export const LOCALE_COOKIE = "NEXT_LOCALE";

export const localeNames: Record<Locale, string> = {
  pap: "Papiamentu",
  es: "Español",
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (locales as readonly string[]).includes(value);
}
