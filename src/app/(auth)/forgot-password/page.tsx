"use client";
import { useActionState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Field } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { requestPasswordReset } from "../actions";

export default function ForgotPasswordPage() {
  const t = useTranslations();
  const [state, action] = useActionState(requestPasswordReset, null);
  return (
    <>
      <h1 className="text-2xl font-semibold">{t("auth.forgotTitle")}</h1>
      <p className="mb-6 mt-1 text-sm text-muted-foreground">{t("auth.forgotSubtitle")}</p>
      <form action={action} className="space-y-4">
        <Field label={t("auth.email")} htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </Field>
        <FormMessage state={state} />
        <SubmitButton className="w-full">{t("auth.sendLink")}</SubmitButton>
        <p className="text-center text-sm">
          <Link href="/login" className="text-muted-foreground underline-offset-4 hover:underline">
            {t("common.back")}
          </Link>
        </p>
      </form>
    </>
  );
}
