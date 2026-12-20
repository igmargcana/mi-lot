"use server";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { dbErrorMessage } from "@/lib/db-error";
import { toE164 } from "@/lib/phone";
import {
  PUBLIC_STATUSES, getPublicNumbers, newAccessToken, sha256Hex, verifyTurnstile, visitorHash,
} from "@/lib/public";

async function publicCampaign(campaignId: string) {
  const admin = createAdminClient();
  if (!admin || !z.uuid().safeParse(campaignId).success) return null;
  const { data } = await admin
    .from("campaigns")
    .select("id, organization_id, slug, status, digits, range_start, range_end, max_numbers_per_registration")
    .eq("id", campaignId)
    .in("status", [...PUBLIC_STATUSES])
    .maybeSingle();
  return data ? { admin, campaign: data } : null;
}

export async function publicNumbersAction(campaignId: string, from: number, to: number) {
  const ctx = await publicCampaign(campaignId);
  if (!ctx) return [];
  const a = Math.max(ctx.campaign.range_start, Math.trunc(from));
  const b = Math.min(ctx.campaign.range_end, Math.trunc(to), a + 999);
  return getPublicNumbers(campaignId, a, b);
}

export async function publicLuckyPick(campaignId: string, count: number, exclude: number[]) {
  const ctx = await publicCampaign(campaignId);
  if (!ctx || ctx.campaign.status !== "active") return [];
  const { data } = await ctx.admin.rpc("lucky_pick", {
    p_campaign: campaignId,
    p_count: Math.max(1, Math.min(ctx.campaign.max_numbers_per_registration, Math.trunc(count) || 1)),
    p_exclude: exclude.filter((n) => Number.isInteger(n)).slice(0, 500),
  });
  return data ?? [];
}

export type PublicRegisterState = {
  ok: false;
  message: string;
  fieldErrors?: Record<string, string>;
  takenNumbers?: number[];
} | null;

const schema = z.object({
  campaign_id: z.uuid(),
  numbers: z
    .string()
    .transform((v) => [...new Set(v.split(",").map((s) => s.trim()).filter(Boolean).map(Number))])
    .pipe(z.array(z.number().int().min(0).max(9_999_999)).min(1).max(500)),
  full_name: z.string().trim().min(2).max(160),
  phone: z.string().max(40),
  email: z.union([z.literal(""), z.email()]),
  payment_method_id: z.union([z.literal(""), z.uuid()]),
  for_other: z.boolean(),
  buyer_name: z.string().trim().max(160),
  buyer_phone: z.string().max(40),
  terms: z.literal(true),
  privacy: z.literal(true),
  whatsapp_consent: z.boolean(),
  website: z.string().max(0), // honeypot: real people leave it empty
});

export async function publicRegister(_: PublicRegisterState, form: FormData): Promise<PublicRegisterState> {
  const t = await getTranslations();
  const locale = await getLocale();
  const parsed = schema.safeParse({
    campaign_id: form.get("campaign_id"),
    numbers: form.get("numbers") ?? "",
    full_name: form.get("full_name") ?? "",
    phone: form.get("phone") ?? "",
    email: String(form.get("email") ?? "").trim().toLowerCase(),
    payment_method_id: form.get("payment_method_id") ?? "",
    for_other: form.get("for_other") === "on",
    buyer_name: form.get("buyer_name") ?? "",
    buyer_phone: form.get("buyer_phone") ?? "",
    terms: form.get("terms") === "on",
    privacy: form.get("privacy") === "on",
    whatsapp_consent: form.get("whatsapp_consent") === "on",
    website: form.get("website") ?? "",
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) {
      const k = String(i.path[0] ?? "");
      if (!k || fieldErrors[k]) continue;
      fieldErrors[k] =
        k === "numbers" ? t("errors.NO_NUMBERS")
        : k === "terms" || k === "privacy" ? t("public.mustAccept")
        : t("errors.invalid");
    }
    return { ok: false, message: t("errors.invalid"), fieldErrors };
  }
  const d = parsed.data;

  const phone = toE164(d.phone);
  if (!phone) return { ok: false, message: t("errors.INVALID_PHONE"), fieldErrors: { phone: t("errors.INVALID_PHONE") } };
  let buyerPhone: string | null = null;
  if (d.for_other) {
    buyerPhone = toE164(d.buyer_phone);
    if (d.buyer_name.length < 2) return { ok: false, message: t("errors.invalid"), fieldErrors: { buyer_name: t("errors.INVALID_NAME") } };
    if (!buyerPhone) return { ok: false, message: t("errors.INVALID_PHONE"), fieldErrors: { buyer_phone: t("errors.INVALID_PHONE") } };
  }

  if (!(await verifyTurnstile(String(form.get("cf-turnstile-response") ?? "") || null))) {
    return { ok: false, message: t("public.botCheckFailed") };
  }

  const ctx = await publicCampaign(d.campaign_id);
  if (!ctx) return { ok: false, message: t("public.notConfigured") };
  const { admin, campaign } = ctx;

  if (d.payment_method_id) {
    const { data: m } = await admin
      .from("payment_methods")
      .select("id")
      .eq("id", d.payment_method_id)
      .eq("organization_id", campaign.organization_id)
      .eq("active", true)
      .maybeSingle();
    if (!m) return { ok: false, message: t("errors.invalid") };
  }

  const submittedBy = d.for_other ? { name: d.buyer_name, phone: buyerPhone } : null;
  const { data, error } = await admin.rpc("register_tickets", {
    p_campaign: campaign.id,
    p_numbers: d.numbers,
    p_customer: {
      full_name: d.full_name,
      phone_e164: phone,
      email: d.email || null,
      locale,
      whatsapp_consent: d.whatsapp_consent,
    },
    p_source: "public",
    p_payment_method: d.payment_method_id || undefined,
    p_notes: submittedBy ? `${t("public.submittedByNote")}: ${submittedBy.name} (${submittedBy.phone})` : undefined,
    p_terms_accepted: true,
    p_ip_hash: await visitorHash(),
  });
  if (error) {
    const taken = error.message === "NUMBERS_TAKEN" && error.details
      ? error.details.split(",").filter(Boolean).map(Number)
      : undefined;
    return { ok: false, message: dbErrorMessage(t, error, campaign.digits), takenNumbers: taken };
  }

  const r = data as { registration_id: string; reference_code: string };
  const token = newAccessToken();
  await admin
    .from("registrations")
    .update({ access_token_hash: sha256Hex(token), submitted_by: submittedBy })
    .eq("id", r.registration_id);

  redirect(`/r/${campaign.slug}/done/${r.reference_code}?k=${token}`);
}

/** Customer uploads a payment proof from the confirmation page. It waits for staff review. */
export async function uploadProofAction(
  _: { ok: boolean; message: string } | null,
  form: FormData,
): Promise<{ ok: boolean; message: string } | null> {
  const t = await getTranslations();
  const admin = createAdminClient();
  if (!admin) return { ok: false, message: t("public.notConfigured") };
  const reference = String(form.get("reference") ?? "");
  const token = String(form.get("k") ?? "");
  const amount = Number(form.get("amount"));
  const file = form.get("file");
  if (!token || !(file instanceof File) || file.size === 0) return { ok: false, message: t("errors.invalid") };
  if (!(amount > 0)) return { ok: false, message: t("errors.INVALID_AMOUNT") };
  if (file.size > 5 * 1024 * 1024 || !["image/png", "image/jpeg", "image/webp", "application/pdf"].includes(file.type)) {
    return { ok: false, message: t("public.proofRules") };
  }

  const { data: reg } = await admin
    .from("registrations")
    .select("id, organization_id, amount_due, amount_paid, payment_status, campaign:campaigns(allow_proof_upload)")
    .eq("reference_code", reference)
    .eq("access_token_hash", sha256Hex(token))
    .maybeSingle();
  if (!reg || !reg.campaign?.allow_proof_upload) return { ok: false, message: t("errors.FORBIDDEN") };
  if (reg.payment_status === "paid" || reg.payment_status === "cancelled" || reg.payment_status === "refunded") {
    return { ok: false, message: t("errors.REGISTRATION_CLOSED") };
  }
  const { count } = await admin
    .from("payments")
    .select("id", { count: "exact", head: true })
    .eq("registration_id", reg.id)
    .eq("review_state", "pending_review");
  if ((count ?? 0) >= 3) return { ok: false, message: t("public.proofLimit") };

  const ext = file.type === "application/pdf" ? "pdf" : file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${reg.organization_id}/${reg.id}/${crypto.randomUUID()}.${ext}`;
  const { error: upErr } = await admin.storage.from("payment-proofs").upload(path, file, { contentType: file.type });
  if (upErr) return { ok: false, message: t("errors.generic") };

  const { error } = await admin.rpc("record_payment", {
    p_registration: reg.id,
    p_amount: Math.round(amount * 100) / 100,
    p_proof_path: path,
    p_needs_review: true,
    p_notes: t("public.proofNote"),
  });
  if (error) return { ok: false, message: dbErrorMessage(t, error) };
  return { ok: true, message: t("public.proofReceived") };
}
