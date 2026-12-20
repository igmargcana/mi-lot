"use server";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import type { FormState } from "@/components/ui/form-message";
import { requireStaff } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage } from "@/lib/db-error";

function refresh(id: string) {
  revalidatePath(`/registrations/${id}`);
  revalidatePath("/numbers");
  revalidatePath("/dashboard");
  revalidatePath("/customers", "layout");
}

export async function recordPaymentAction(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff(["admin", "sales_agent"]);
  const t = await getTranslations();
  const parsed = z
    .object({
      registration_id: z.uuid(),
      amount: z.coerce.number().positive().max(10_000_000),
      method_id: z.union([z.literal(""), z.uuid()]),
      paid_at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
      reference: z.string().trim().max(120),
      notes: z.string().trim().max(1000),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: t("errors.invalid") };
  const d = parsed.data;
  const paidAt = new Date(`${d.paid_at}:00-04:00`);
  if (paidAt.getTime() > Date.now() + 5 * 60 * 1000) return { ok: false, message: t("registrations.paidAtFuture") };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_payment", {
    p_registration: d.registration_id,
    p_amount: Math.round(d.amount * 100) / 100,
    p_method: d.method_id || undefined,
    p_paid_at: paidAt.toISOString(),
    p_reference: d.reference || undefined,
    p_notes: d.notes || undefined,
  });
  if (error) return { ok: false, message: dbErrorMessage(t, error) };
  refresh(d.registration_id);
  const status = (data as { payment_status?: string } | null)?.payment_status ?? "pending";
  return { ok: true, message: t("registrations.paymentRecorded", { status: t(`paymentStatus.${status}`) }) };
}

export async function cancelRegistrationAction(id: string, reason: string): Promise<FormState> {
  await requireStaff(["admin", "sales_agent"]);
  const t = await getTranslations();
  if (!reason.trim()) return { ok: false, message: t("errors.REASON_REQUIRED") };
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_registration", { p_registration: id, p_reason: reason.trim().slice(0, 500) });
  if (error) return { ok: false, message: dbErrorMessage(t, error) };
  refresh(id);
  return { ok: true, message: t("registrations.cancelled") };
}

export async function extendReservationAction(id: string, hours: number): Promise<FormState> {
  await requireStaff(["admin", "sales_agent"]);
  const t = await getTranslations();
  const h = Math.trunc(hours);
  if (!(h >= 1 && h <= 720)) return { ok: false, message: t("errors.invalid") };
  const supabase = await createClient();
  const { error } = await supabase.rpc("extend_reservation", {
    p_registration: id,
    p_new_expiry: new Date(Date.now() + h * 3600 * 1000).toISOString(),
  });
  if (error) return { ok: false, message: dbErrorMessage(t, error) };
  refresh(id);
  return { ok: true, message: t("registrations.extended") };
}

export async function reviewPaymentAction(paymentId: string, registrationId: string, approve: boolean): Promise<FormState> {
  await requireStaff(["admin"]);
  const t = await getTranslations();
  if (!z.uuid().safeParse(paymentId).success) return { ok: false, message: t("errors.invalid") };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("review_payment", { p_payment: paymentId, p_approve: approve });
  if (error) return { ok: false, message: dbErrorMessage(t, error) };
  refresh(registrationId);
  return {
    ok: true,
    message: approve
      ? t("registrations.proofApproved", { status: t(`paymentStatus.${data ?? "pending"}`) })
      : t("registrations.proofRejected"),
  };
}
