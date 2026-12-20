"use server";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { locales } from "@/i18n/config";
import type { FormState } from "@/components/ui/form-message";
import { errorKey, requireStaff } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { toE164 } from "@/lib/phone";

export async function updateCustomer(_: FormState, form: FormData): Promise<FormState> {
  const session = await requireStaff(["admin", "sales_agent"]);
  const t = await getTranslations();
  const parsed = z
    .object({
      id: z.uuid(),
      full_name: z.string().trim().min(2).max(160),
      phone: z.string(),
      email: z.union([z.literal(""), z.email()]),
      locale: z.enum(locales),
      notes: z.string().trim().max(2000),
      whatsapp_consent: z.boolean(),
      marketing_consent: z.boolean(),
    })
    .safeParse({
      id: form.get("id"),
      full_name: form.get("full_name") ?? "",
      phone: form.get("phone") ?? "",
      email: String(form.get("email") ?? "").trim().toLowerCase(),
      locale: form.get("locale"),
      notes: form.get("notes") ?? "",
      whatsapp_consent: form.get("whatsapp_consent") === "on",
      marketing_consent: form.get("marketing_consent") === "on",
    });
  if (!parsed.success) return { ok: false, message: t("errors.invalid") };
  const d = parsed.data;
  const phone = toE164(d.phone);
  if (!phone) return { ok: false, message: t("errors.INVALID_PHONE"), fieldErrors: { phone: t("errors.INVALID_PHONE") } };

  const supabase = await createClient();
  const { data: current } = await supabase
    .from("customers")
    .select("whatsapp_consent_at, marketing_consent_at")
    .eq("id", d.id)
    .eq("organization_id", session.org.id)
    .maybeSingle();
  if (!current) return { ok: false, message: t("errors.FORBIDDEN") };
  const now = new Date().toISOString();

  const { error } = await supabase
    .from("customers")
    .update({
      full_name: d.full_name,
      phone_e164: phone,
      email: d.email || null,
      locale: d.locale,
      notes: d.notes || null,
      // Keep the original consent time; clear it when consent is withdrawn.
      whatsapp_consent_at: d.whatsapp_consent ? (current.whatsapp_consent_at ?? now) : null,
      marketing_consent_at: d.marketing_consent ? (current.marketing_consent_at ?? now) : null,
    })
    .eq("id", d.id)
    .eq("organization_id", session.org.id);
  if (error) {
    return error.code === "23505"
      ? { ok: false, message: t("customers.phoneTaken"), fieldErrors: { phone: t("customers.phoneTaken") } }
      : { ok: false, message: t(errorKey(error.message)) };
  }
  revalidatePath(`/customers/${d.id}`);
  revalidatePath("/customers");
  return { ok: true, message: t("common.saved") };
}
