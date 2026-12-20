"use client";
import { useActionState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Field } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { signUp } from "../actions";

export default function SignupPage() {
  const t = useTranslations("auth");
  const [state, action] = useActionState(signUp, null);
  return (
    <>
      <h1 className="text-2xl font-semibold">{t("signupTitle")}</h1>
      <p className="mb-6 mt-1 text-sm text-muted-foreground">{t("signupSubtitle")}</p>
      <form action={action} className="space-y-4">
        <Field label={t("fullName")} htmlFor="fullName">
          <Input id="fullName" name="fullName" autoComplete="name" required minLength={2} />
        </Field>
        <Field label={t("email")} htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </Field>
        <Field label={t("password")} htmlFor="password" hint={t("passwordRule")} error={state?.fieldErrors?.password}>
          <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} />
        </Field>
        <FormMessage state={state} />
        <SubmitButton className="w-full">{t("signUp")}</SubmitButton>
        <p className="text-center text-sm text-muted-foreground">
          {t("haveAccount")}{" "}
          <Link href="/login" className="font-medium text-foreground underline-offset-4 hover:underline">
            {t("signIn")}
          </Link>
        </p>
      </form>
    </>
  );
}
