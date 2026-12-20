export type CampaignTextField = "description" | "prize_name" | "prize_description";
export type CampaignTranslations = Partial<Record<string, Partial<Record<CampaignTextField, string>>>>;

/** A campaign's description / prize text in the visitor's language, falling back to the base (Papiamentu) text. */
export function campaignText(
  c: { translations?: unknown } & Partial<Record<CampaignTextField, string | null>>,
  field: CampaignTextField,
  locale: string,
): string | null {
  const t = (c.translations ?? {}) as CampaignTranslations;
  return t[locale]?.[field]?.trim() || c[field] || null;
}
