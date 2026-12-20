"use server";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { locales } from "@/i18n/config";
import { requireStaff } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage } from "@/lib/db-error";
import { toE164 } from "@/lib/phone";
import { buildRegistrationMessage, type WhatsAppDraft } from "@/lib/wa-message";

export type FoundCustomer = {
  id: string;
  full_name: string;
  email: string | null;
  locale: string;
  whatsapp_consent: boolean;
  phone_e164: string;
};

export async function findCustomerByPhone(phone: string): Promise<FoundCustomer | null> {
  const session = await requireStaff(["admin", "sales_agent"]);
  const e164 = toE164(phone);
  if (!e164) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("customers")
    .select("id, full_name, email, locale, whatsapp_consent_at, phone_e164")
    .eq("organization_id", session.org.id)
    .eq("phone_e164", e164)
    .maybeSingle();
  if (!data) return null;
  return { ...data, whatsapp_consent: Boolean(data.whatsapp_consent_at) };
}

export type RegisterState = {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string>;
  takenNumbers?: number[];
  result?: {
    registrationId: string;
    customerId: string;
    reference: string;
    numbers: string[];
    amountDue: number;
    paymentStatus: string;
    expiresAt: string | null;
    whatsapp: WhatsAppDraft | null;
  };
} | null;

const schema = z.object({
  campaign_id: z.uuid(),
  numbers: z
    .string()
    .transform((v) => [...new Set(v.split(",").map((s) => s.trim()).filter(Boolean).map(Number))])
    .pipe(z.array(z.number().int().min(0).max(9_999_999)).min(1).max(500)),
  phone: z.string(),
  full_name: z.string().trim().min(2).max(160),
  email: z.union([z.literal(""), z.email()]),
  locale: z.enum(locales),
  whatsapp_consent: z.boolean(),
  payment_method_id: z.union([z.literal(""), z.uuid()]),
  amount: z.coerce.number().min(0).max(10_000_000),
  payment_reference: z.string().trim().max(120),
  notes: z.string().trim().max(1000),
  reserve: z.boolean(),
  reserve_minutes: z.coerce.number().int().min(5).max(43200),
});

export async function registerAction(_: RegisterState, form: FormData): Promise<RegisterState> {
  await requireStaff(["admin", "sales_agent"]);
  const t = await getTranslations();
  const parsed = schema.safeParse({
    campaign_id: form.get("campaign_id"),
    numbers: form.get("numbers") ?? "",
    phone: form.get("phone") ?? "",
    full_name: form.get("full_name") ?? "",
    email: String(form.get("email") ?? "").trim(),
    locale: form.get("locale"),
    whatsapp_consent: form.get("whatsapp_consent") === "on",
    payment_method_id: form.get("payment_method_id") ?? "",
    amount: form.get("amount") || 0,
    payment_reference: form.get("payment_reference") ?? "",
    notes: form.get("notes") ?? "",
    reserve: form.get("reserve") === "on",
    reserve_minutes: form.get("reserve_minutes") || 1440,
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) {
      const k = String(i.path[0] ?? "");
      if (k && !fieldErrors[k]) fieldErrors[k] = k === "numbers" ? t("errors.NO_NUMBERS") : t("errors.invalid");
    }
    return { ok: false, message: t("errors.invalid"), fieldErrors };
  }
  const d = parsed.data;
  const phone = toE164(d.phone);
  if (!phone) return { ok: false, message: t("errors.INVALID_PHONE"), fieldErrors: { phone: t("errors.INVALID_PHONE") } };
  if (d.reserve && d.amount > 0) {
    return { ok: false, message: t("register.reserveNoPayment"), fieldErrors: { amount: t("register.reserveNoPayment") } };
  }

  const supabase = await createClient();
  const { data: campaign } = await supabase.from("campaigns").select("digits, ticket_price").eq("id", d.campaign_id).maybeSingle();
  if (!campaign) return { ok: false, message: t("errors.CAMPAIGN_NOT_FOUND") };
  const due = Math.round(Number(campaign.ticket_price) * d.numbers.length * 100) / 100;
  if (d.amount > due) {
    return { ok: false, message: t("errors.AMOUNT_EXCEEDS_OUTSTANDING"), fieldErrors: { amount: t("errors.AMOUNT_EXCEEDS_OUTSTANDING") } };
  }

  const { data, error } = await supabase.rpc("register_tickets", {
    p_campaign: d.campaign_id,
    p_numbers: d.numbers,
    p_customer: {
      full_name: d.full_name,
      phone_e164: phone,
      email: d.email || null,
      locale: d.locale,
      whatsapp_consent: d.whatsapp_consent,
    },
    p_source: "staff",
    p_payment_method: d.payment_method_id || undefined,
    p_notes: d.notes || undefined,
    p_payment: d.amount > 0
      ? { amount: d.amount, method_id: d.payment_method_id || null, reference: d.payment_reference || null }
      : undefined,
    p_reserve_minutes: d.reserve ? d.reserve_minutes : undefined,
  });

  if (error) {
    const taken = error.message === "NUMBERS_TAKEN" && error.details
      ? error.details.split(",").filter(Boolean).map(Number)
      : undefined;
    return { ok: false, message: dbErrorMessage(t, error, campaign.digits), takenNumbers: taken };
  }

  const r = data as {
    registration_id: string; reference_code: string; customer_id: string; amount_due: number;
    payment_status: string; expires_at: string | null; tickets: { label: string }[];
  };
  const whatsapp = await buildRegistrationMessage(supabase, r.registration_id);
  revalidatePath("/numbers");
  revalidatePath("/dashboard");
  revalidatePath("/customers");
  return {
    ok: true,
    message: t("register.success", { reference: r.reference_code }),
    result: {
      registrationId: r.registration_id,
      customerId: r.customer_id,
      reference: r.reference_code,
      numbers: r.tickets.map((x) => x.label),
      amountDue: Number(r.amount_due),
      paymentStatus: r.payment_status,
      expiresAt: r.expires_at,
      whatsapp,
    },
  };
}
