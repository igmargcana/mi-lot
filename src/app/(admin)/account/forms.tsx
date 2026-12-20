"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Field } from "@/components/ui/label";
import { Input, NativeSelect } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { localeNames, locales } from "@/i18n/config";
import { updatePassword } from "@/app/(auth)/actions";
import { saveProfile } from "./actions";

export function ProfileForm({ profile, email }: { profile: { full_name: string | null; phone: string | null; locale: string }; email: string }) {
  const t = useTranslations();
  const [state, action] = useActionState(saveProfile, null);
  return (
    <form action={action} className="grid gap-4 md:grid-cols-2">
      <Field label={t("auth.fullName")} htmlFor="full_name">
        <Input id="full_name" name="full_name" defaultValue={profile.full_name ?? ""} required minLength={2} />
      </Field>
      <Field label={t("auth.email")} htmlFor="email">
        <Input id="email" value={email} disabled readOnly />
      </Field>
      <Field label={t("account.phone")} htmlFor="phone">
        <Input id="phone" name="phone" type="tel" defaultValue={profile.phone ?? ""} />
      </Field>
      <Field label={t("account.language")} htmlFor="locale">
        <NativeSelect id="locale" name="locale" defaultValue={profile.locale}>
          {locales.map((l) => <option key={l} value={l}>{localeNames[l]}</option>)}
        </NativeSelect>
      </Field>
      <div className="flex items-center gap-3 md:col-span-2">
        <SubmitButton>{t("common.save")}</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function PasswordForm() {
  const t = useTranslations();
  const [state, action] = useActionState(updatePassword, null);
  return (
    <form action={action} className="grid gap-4 md:grid-cols-2">
      <Field label={t("auth.newPassword")} htmlFor="password" hint={t("auth.passwordRule")}>
        <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} />
      </Field>
      <Field label={t("auth.confirmPassword")} htmlFor="confirm">
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required minLength={10} />
      </Field>
      <div className="flex items-center gap-3 md:col-span-2">
        <SubmitButton variant="outline">{t("account.changePassword")}</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
