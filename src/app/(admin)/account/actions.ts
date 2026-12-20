"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { locales } from "@/i18n/config";
import type { FormState } from "@/components/ui/form-message";
import { LOCALE_COOKIE } from "@/i18n/config";
import { requireStaff } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export async function saveProfile(_: FormState, form: FormData): Promise<FormState> {
  const session = await requireStaff();
  const t = await getTranslations();
  const parsed = z
    .object({
      full_name: z.string().trim().min(2).max(120),
      phone: z.string().trim().max(40).transform((v) => v || null),
      locale: z.enum(locales),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: t("errors.invalid") };
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(parsed.data).eq("id", session.userId);
  if (error) return { ok: false, message: t("errors.generic") };
  (await cookies()).set(LOCALE_COOKIE, parsed.data.locale, { path: "/", maxAge: 31536000, sameSite: "lax" });
  revalidatePath("/", "layout");
  return { ok: true, message: t("common.saved") };
}
