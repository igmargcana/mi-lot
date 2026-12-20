"use server";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { errorKey, requireStaff } from "@/lib/session";
import { dbErrorMessage } from "@/lib/db-error";
import { createClient } from "@/lib/supabase/server";

export type ActionResult = { ok: boolean; message: string; numbers?: number[] };

const numbersSchema = z.array(z.number().int().min(0).max(9_999_999)).min(1).max(500);

export async function blockNumbersAction(campaignId: string, numbers: number[], reason: string, digits: number): Promise<ActionResult> {
  await requireStaff(["admin"]);
  const t = await getTranslations();
  const parsed = numbersSchema.safeParse(numbers);
  if (!parsed.success) return { ok: false, message: t("errors.invalid") };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("block_numbers", {
    p_campaign: campaignId,
    p_numbers: parsed.data,
    p_reason: reason.trim().slice(0, 300) || undefined,
  });
  if (error) return { ok: false, message: dbErrorMessage(t, error, digits) };
  revalidatePath("/numbers");
  return { ok: true, message: t("numbers.blocked", { count: data ?? 0 }) };
}

export async function unblockNumbersAction(campaignId: string, numbers: number[]): Promise<ActionResult> {
  await requireStaff(["admin"]);
  const t = await getTranslations();
  const parsed = numbersSchema.safeParse(numbers);
  if (!parsed.success) return { ok: false, message: t("errors.invalid") };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("unblock_numbers", { p_campaign: campaignId, p_numbers: parsed.data });
  if (error) return { ok: false, message: t(errorKey(error.message)) };
  revalidatePath("/numbers");
  return { ok: true, message: t("numbers.released", { count: data ?? 0 }) };
}

export async function luckyPickAction(campaignId: string, count: number, exclude: number[]): Promise<ActionResult> {
  await requireStaff();
  const t = await getTranslations();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("lucky_pick", {
    p_campaign: campaignId,
    p_count: Math.max(1, Math.min(100, Math.trunc(count) || 1)),
    p_exclude: exclude.slice(0, 500),
  });
  if (error) return { ok: false, message: t(errorKey(error.message)) };
  if (!data?.length) return { ok: false, message: t("numbers.noneFree") };
  return { ok: true, message: "", numbers: data };
}

/** Returns which of the given numbers are already taken (live) in the campaign. */
export async function takenNumbersAction(campaignId: string, numbers: number[]): Promise<number[]> {
  await requireStaff();
  const parsed = numbersSchema.safeParse(numbers);
  if (!parsed.success) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("tickets")
    .select("number")
    .eq("campaign_id", campaignId)
    .in("number", parsed.data)
    .in("status", ["reserved", "registered", "paid", "blocked"]);
  return (data ?? []).map((r) => r.number);
}
