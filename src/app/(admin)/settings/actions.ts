"use server";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import type { FormState } from "@/components/ui/form-message";
import { requireStaff } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

const optionalText = (max: number) =>
  z.string().trim().max(max).transform((v) => (v === "" ? null : v)).nullable();

export async function saveOrganization(_: FormState, form: FormData): Promise<FormState> {
  const session = await requireStaff(["admin"]);
  const t = await getTranslations();
  const parsed = z
    .object({
      name: z.string().trim().min(2).max(120),
      contact_phone: optionalText(40),
      whatsapp_number: optionalText(40),
      email: z.union([z.literal(""), z.string().trim().email()]).transform((v) => v || null),
      address: optionalText(300),
      default_locale: z.enum(["pap", "nl", "en"]),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: t("errors.invalid") };
  const supabase = await createClient();
  const { error } = await supabase.from("organizations").update(parsed.data).eq("id", session.org.id);
  if (error) return { ok: false, message: t("errors.generic") };
  revalidatePath("/", "layout");
  return { ok: true, message: t("common.saved") };
}

export async function saveAppSettings(_: FormState, form: FormData): Promise<FormState> {
  const session = await requireStaff(["admin"]);
  const t = await getTranslations();
  const parsed = z
    .object({
      reservation_default_minutes: z.coerce.number().int().min(5).max(43200),
      retention_months: z.coerce.number().int().min(1).max(120),
      mask_phone_on_tickets: z.boolean(),
      require_mfa_for_admins: z.boolean(),
    })
    .safeParse({
      reservation_default_minutes: form.get("reservation_default_minutes"),
      retention_months: form.get("retention_months"),
      mask_phone_on_tickets: form.get("mask_phone_on_tickets") === "on",
      require_mfa_for_admins: form.get("require_mfa_for_admins") === "on",
    });
  if (!parsed.success) return { ok: false, message: t("errors.invalid") };
  const supabase = await createClient();
  const rows = Object.entries(parsed.data).map(([key, value]) => ({ organization_id: session.org.id, key, value }));
  const { error } = await supabase.from("application_settings").upsert(rows, { onConflict: "organization_id,key" });
  if (error) return { ok: false, message: t("errors.generic") };
  revalidatePath("/settings");
  return { ok: true, message: t("common.saved") };
}

export async function addPaymentMethod(_: FormState, form: FormData): Promise<FormState> {
  const session = await requireStaff(["admin"]);
  const t = await getTranslations();
  const parsed = z
    .object({
      kind: z.enum(["cash", "bank_transfer", "other"]),
      name_pap: z.string().trim().min(1).max(80),
      name_nl: z.string().trim().max(80),
      name_en: z.string().trim().max(80),
      instructions: z.string().trim().max(1000),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: t("errors.invalid") };
  const d = parsed.data;
  const supabase = await createClient();
  const { count } = await supabase
    .from("payment_methods")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", session.org.id);
  const { error } = await supabase.from("payment_methods").insert({
    organization_id: session.org.id,
    kind: d.kind,
    name: { pap: d.name_pap, nl: d.name_nl || d.name_pap, en: d.name_en || d.name_pap },
    instructions: d.instructions ? { pap: d.instructions, nl: d.instructions, en: d.instructions } : {},
    sort_order: (count ?? 0) + 1,
  });
  if (error) return { ok: false, message: t("errors.generic") };
  revalidatePath("/settings");
  return { ok: true, message: t("common.saved") };
}

export async function togglePaymentMethod(id: string, active: boolean): Promise<FormState> {
  await requireStaff(["admin"]);
  const t = await getTranslations();
  const supabase = await createClient();
  const { error } = await supabase.from("payment_methods").update({ active }).eq("id", id);
  if (error) return { ok: false, message: t("errors.generic") };
  revalidatePath("/settings");
  return { ok: true, message: t("common.saved") };
}
