"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import type { FormState } from "@/components/ui/form-message";
import { errorKey, requireStaff } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { toE164 } from "@/lib/phone";

const text = (max: number) => z.string().trim().max(max).transform((v) => (v === "" ? null : v));
const localized = (max: number) =>
  z.object({ pap: z.string().trim().max(max), es: z.string().trim().max(max) })
    .transform((v) => Object.fromEntries(Object.entries(v).filter(([, s]) => s !== "")));

/** "2026-12-24T18:00" typed in Curaçao time (UTC-4, no daylight saving) -> ISO timestamp. */
const curacaoDateTime = z
  .string()
  .trim()
  .transform((v, ctx) => {
    if (!v) return null;
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) {
      ctx.addIssue({ code: "custom", message: "date" });
      return z.NEVER;
    }
    return new Date(`${v}:00-04:00`).toISOString();
  });

const phone = z.string().trim().transform((v, ctx) => {
  if (!v) return null;
  const e164 = toE164(v);
  if (!e164) {
    ctx.addIssue({ code: "custom", message: "phone" });
    return z.NEVER;
  }
  return e164;
});

const campaignSchema = z
  .object({
    name: z.string().trim().min(2).max(160),
    slug: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{1,80}$/),
    description: text(4000),
    prize_name: z.string().trim().min(1).max(200),
    prize_description: text(4000),
    prize_image_path: text(500),
    digits: z.coerce.number().int().min(2).max(7),
    range_start: z.coerce.number().int().min(0),
    range_end: z.coerce.number().int().min(0),
    max_numbers_per_registration: z.coerce.number().int().min(1).max(500),
    ticket_mode: z.enum(["per_number", "combined"]),
    registration_opens_at: curacaoDateTime,
    registration_closes_at: curacaoDateTime,
    draw_at: curacaoDateTime,
    contact_phone: phone,
    whatsapp_number: phone,
    reservation_minutes: z
      .string()
      .transform((v) => (v === "" || v === "none" ? null : Number(v)))
      .pipe(z.number().int().min(5).max(43200).nullable()),
    ticket_price: z.coerce.number().min(0).max(1_000_000).transform((v) => Math.round(v * 100) / 100),
    payment_instructions: localized(2000),
    terms: localized(8000),
    eligibility: localized(2000),
    privacy_notice: localized(4000),
    allow_proof_upload: z.boolean(),
    translations: z.object({
      es: z.object({ description: z.string().trim().max(4000), prize_name: z.string().trim().max(200), prize_description: z.string().trim().max(4000) })
        .transform((v) => Object.fromEntries(Object.entries(v).filter(([, s]) => s !== ""))),
    }),
  })
  .superRefine((v, ctx) => {
    if (v.range_end < v.range_start) ctx.addIssue({ code: "custom", path: ["range_end"], message: "range" });
    if (v.range_end >= 10 ** v.digits) ctx.addIssue({ code: "custom", path: ["range_end"], message: "digits" });
    if (v.registration_opens_at && v.registration_closes_at && v.registration_opens_at >= v.registration_closes_at)
      ctx.addIssue({ code: "custom", path: ["registration_closes_at"], message: "order" });
    if (v.registration_closes_at && v.draw_at && v.registration_closes_at > v.draw_at)
      ctx.addIssue({ code: "custom", path: ["draw_at"], message: "order" });
  });

function readForm(form: FormData) {
  const loc = (key: string) => ({
    pap: String(form.get(`${key}_pap`) ?? ""),
    es: String(form.get(`${key}_es`) ?? ""),
  });
  const s = (k: string) => String(form.get(k) ?? "");
  const minutes = s("reservation_minutes") === "custom" ? s("reservation_custom") : s("reservation_minutes");
  return {
    name: s("name"), slug: s("slug"), description: s("description"),
    prize_name: s("prize_name"), prize_description: s("prize_description"), prize_image_path: s("prize_image_path"),
    digits: s("digits"), range_start: s("range_start"), range_end: s("range_end"),
    max_numbers_per_registration: s("max_numbers_per_registration"), ticket_mode: s("ticket_mode"),
    registration_opens_at: s("registration_opens_at"), registration_closes_at: s("registration_closes_at"), draw_at: s("draw_at"),
    contact_phone: s("contact_phone"), whatsapp_number: s("whatsapp_number"), reservation_minutes: minutes,
    ticket_price: s("ticket_price"),
    payment_instructions: loc("payment_instructions"), terms: loc("terms"), eligibility: loc("eligibility"),
    privacy_notice: loc("privacy_notice"),
    allow_proof_upload: form.get("allow_proof_upload") === "on",
    translations: {
      es: {
        description: s("description_es"),
        prize_name: s("prize_name_es"),
        prize_description: s("prize_description_es"),
      },
    },
  };
}

const FIELD_MESSAGES: Record<string, string> = {
  range_end: "campaigns.errors.range",
  registration_closes_at: "campaigns.errors.dateOrder",
  draw_at: "campaigns.errors.dateOrder",
  contact_phone: "errors.INVALID_PHONE",
  whatsapp_number: "errors.INVALID_PHONE",
  slug: "campaigns.errors.slug",
};

export async function saveCampaign(_: FormState, form: FormData): Promise<FormState> {
  const session = await requireStaff(["admin"]);
  const t = await getTranslations();
  const id = String(form.get("id") ?? "") || null;
  const parsed = campaignSchema.safeParse(readForm(form));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "");
      if (key && !fieldErrors[key]) fieldErrors[key] = t(FIELD_MESSAGES[key] ?? "errors.invalid");
    }
    return { ok: false, message: t("errors.invalid"), fieldErrors };
  }
  const supabase = await createClient();
  const row = parsed.data;

  if (id) {
    const { error } = await supabase.from("campaigns").update(row).eq("id", id).eq("organization_id", session.org.id);
    if (error) return { ok: false, message: error.code === "23505" ? t("errors.slugTaken") : t(errorKey(error.message)) };
    revalidatePath("/campaigns");
    revalidatePath(`/campaigns/${id}`);
    redirect(`/campaigns/${id}?saved=1`);
  }

  const { data, error } = await supabase
    .from("campaigns")
    .insert({ ...row, organization_id: session.org.id })
    .select("id")
    .single();
  if (error || !data) {
    return { ok: false, message: error?.code === "23505" ? t("errors.slugTaken") : t(errorKey(error?.message)) };
  }
  revalidatePath("/campaigns");
  redirect(`/campaigns/${data.id}?created=1`);
}

export async function changeCampaignStatus(
  campaignId: string,
  status: string,
  permitReference?: string,
): Promise<FormState> {
  await requireStaff(["admin"]);
  const t = await getTranslations();
  const parsed = z
    .enum(["draft", "active", "paused", "sold_out", "closed", "completed", "cancelled"])
    .safeParse(status);
  if (!parsed.success) return { ok: false, message: t("errors.invalid") };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_campaign_status", {
    p_campaign: campaignId,
    p_status: parsed.data,
    p_permit_reference: permitReference?.trim() || undefined,
  });
  if (error) return { ok: false, message: t(errorKey(error.message)) };
  revalidatePath("/campaigns");
  revalidatePath(`/campaigns/${campaignId}`);
  revalidatePath("/dashboard");
  return { ok: true, message: t("campaigns.statusChanged", { status: t(`campaignStatus.${parsed.data}`) }) };
}

export async function deleteCampaign(campaignId: string): Promise<FormState> {
  const session = await requireStaff(["admin"]);
  const t = await getTranslations();
  const supabase = await createClient();
  const { data: c } = await supabase.from("campaigns").select("status").eq("id", campaignId).single();
  if (!c || c.status !== "draft") return { ok: false, message: t("campaigns.errors.deleteDraftOnly") };
  const { error } = await supabase.from("campaigns").delete().eq("id", campaignId).eq("organization_id", session.org.id);
  if (error) return { ok: false, message: t(errorKey(error.message)) };
  revalidatePath("/campaigns");
  redirect("/campaigns?deleted=1");
}
