import "server-only";
import { getTranslations } from "next-intl/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { isLocale } from "@/i18n/config";
import { whatsappLink } from "@/lib/phone";

export type WhatsAppDraft = { text: string; url: string; phone: string; locale: string };

/** Fills {{placeholders}}; unknown placeholders are left out. */
export function fillTemplate(body: string, values: Record<string, string>) {
  return body.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) => values[key] ?? "");
}

/**
 * Builds the registration (or payment) confirmation for the manual WhatsApp fallback:
 * the organization's template in the customer's language, ready for a wa.me link.
 */
export async function buildRegistrationMessage(
  supabase: SupabaseClient<Database>,
  registrationId: string,
): Promise<WhatsAppDraft | null> {
  const { data: reg } = await supabase
    .from("registrations")
    .select(
      "organization_id, amount_due, payment_status, customer:customers(full_name, phone_e164, locale), campaign:campaigns(name), tickets(number, number_label, status)",
    )
    .eq("id", registrationId)
    .maybeSingle();
  if (!reg?.customer || !reg.campaign) return null;

  const locale = isLocale(reg.customer.locale) ? reg.customer.locale : "pap";
  const key = reg.payment_status === "paid" ? "payment_confirmation" : "registration_confirmation";
  const { data: templates } = await supabase
    .from("message_templates")
    .select("locale, body")
    .eq("organization_id", reg.organization_id)
    .eq("key", key)
    .eq("active", true);
  const template = templates?.find((x) => x.locale === locale) ?? templates?.find((x) => x.locale === "pap") ?? templates?.[0];
  if (!template) return null;

  const tStatus = await getTranslations({ locale, namespace: "paymentStatus" });
  const live = reg.tickets.filter((x) => ["reserved", "registered", "paid"].includes(x.status));
  const numbers = (live.length ? live : reg.tickets).sort((a, b) => a.number - b.number).map((x) => x.number_label);
  const text = fillTemplate(template.body, {
    customer_name: reg.customer.full_name,
    campaign_name: reg.campaign.name,
    ticket_numbers: numbers.join(", "),
    total_amount: Number(reg.amount_due).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    payment_status: tStatus(reg.payment_status),
  });
  return { text, url: whatsappLink(reg.customer.phone_e164, text), phone: reg.customer.phone_e164, locale };
}
