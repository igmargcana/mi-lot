"use client";
import { useActionState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Field } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { updatePassword } from "../actions";

export default function ResetPasswordPage() {
  const t = useTranslations();
  const [state, action] = useActionState(updatePassword, null);
  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold">{t("auth.resetTitle")}</h1>
      <form action={action} className="space-y-4">
        <Field label={t("auth.newPassword")} htmlFor="password" hint={t("auth.passwordRule")}>
          <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} />
        </Field>
        <Field label={t("auth.confirmPassword")} htmlFor="confirm">
          <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required minLength={10} />
        </Field>
        <FormMessage state={state} />
        {state?.ok ? (
          <Link href="/dashboard" className="block text-center text-sm font-medium underline-offset-4 hover:underline">
            {t("nav.dashboard")}
          </Link>
        ) : (
          <SubmitButton className="w-full">{t("auth.updatePassword")}</SubmitButton>
        )}
      </form>
    </>
  );
}
