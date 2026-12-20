"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Field } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { verifyMfa } from "../actions";

export function MfaForm({ next }: { next?: string }) {
  const t = useTranslations("auth");
  const [state, action] = useActionState(verifyMfa, null);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <Field label={t("code")} htmlFor="code">
        <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" required autoFocus />
      </Field>
      <FormMessage state={state} />
      <SubmitButton className="w-full">{t("verify")}</SubmitButton>
    </form>
  );
}
