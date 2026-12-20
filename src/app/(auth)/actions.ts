"use server";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { z } from "zod";
import type { FormState } from "@/components/ui/form-message";
import { createClient } from "@/lib/supabase/server";
import { safeNext, siteUrl } from "@/lib/site-url";

const email = z.string().trim().toLowerCase().email();
const password = z.string().min(10).max(128);

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const t = await getTranslations();
  const parsed = z.object({ email, password: z.string().min(1) }).safeParse({
    email: form.get("email"),
    password: form.get("password"),
  });
  if (!parsed.success) return { ok: false, message: t("auth.invalidCredentials") };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { ok: false, message: t("auth.invalidCredentials") };

  const next = safeNext(form.get("next"));
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal && aal.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
    redirect(`/mfa?next=${encodeURIComponent(next)}`);
  }
  redirect(next);
}

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const t = await getTranslations();
  const parsed = z
    .object({ fullName: z.string().trim().min(2).max(120), email, password })
    .safeParse({ fullName: form.get("fullName"), email: form.get("email"), password: form.get("password") });
  if (!parsed.success) {
    const issues = parsed.error.flatten().fieldErrors;
    return {
      ok: false,
      message: t("errors.invalid"),
      fieldErrors: issues.password ? { password: t("auth.passwordRule") } : undefined,
    };
  }
  const supabase = await createClient();
  const locale = await getLocale();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName, locale },
      emailRedirectTo: `${await siteUrl()}/auth/callback?next=/dashboard`,
    },
  });
  if (error) return { ok: false, message: error.message };
  if (data.session) redirect("/dashboard");
  return { ok: true, message: t("auth.checkEmail") };
}

export async function requestPasswordReset(_: FormState, form: FormData): Promise<FormState> {
  const t = await getTranslations();
  const parsed = email.safeParse(form.get("email"));
  if (parsed.success) {
    const supabase = await createClient();
    await supabase.auth.resetPasswordForEmail(parsed.data, {
      redirectTo: `${await siteUrl()}/auth/callback?next=/reset-password`,
    });
  }
  // Same answer whether or not the account exists
  return { ok: true, message: t("auth.linkSent") };
}

export async function updatePassword(_: FormState, form: FormData): Promise<FormState> {
  const t = await getTranslations();
  const pw = form.get("password");
  if (pw !== form.get("confirm")) return { ok: false, message: t("auth.passwordsDontMatch") };
  const parsed = password.safeParse(pw);
  if (!parsed.success) return { ok: false, message: t("auth.passwordRule") };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data });
  if (error) return { ok: false, message: error.message };
  return { ok: true, message: t("auth.passwordUpdated") };
}

export async function verifyMfa(_: FormState, form: FormData): Promise<FormState> {
  const t = await getTranslations();
  const code = String(form.get("code") ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { ok: false, message: t("auth.invalidCode") };
  const supabase = await createClient();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const factor = factors?.totp.find((f) => f.status === "verified");
  if (!factor) redirect("/dashboard");
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
  if (error) return { ok: false, message: t("auth.invalidCode") };
  redirect(safeNext(form.get("next")));
}

export async function createOrganization(_: FormState, form: FormData): Promise<FormState> {
  const t = await getTranslations();
  const parsed = z
    .object({
      name: z.string().trim().min(2).max(120),
      slug: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{1,62}$/),
    })
    .safeParse({ name: form.get("name"), slug: form.get("slug") });
  if (!parsed.success) return { ok: false, message: t("errors.invalid") };
  const supabase = await createClient();
  const { error } = await supabase.rpc("bootstrap_organization", { p_name: parsed.data.name, p_slug: parsed.data.slug });
  if (error) {
    if (error.code === "23505") return { ok: false, message: t("errors.slugTaken") };
    return { ok: false, message: error.message.includes("FORBIDDEN") ? t("errors.FORBIDDEN") : t("errors.generic") };
  }
  redirect("/dashboard");
}
