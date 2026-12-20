"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Field } from "@/components/ui/label";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage, type FormState } from "@/components/ui/form-message";
import { localeNames, locales } from "@/i18n/config";
import { updateCustomer } from "../actions";

export function CustomerForm({
  customer,
  readOnly,
}: {
  customer: {
    id: string; full_name: string; phone_e164: string; email: string | null; locale: string; notes: string | null;
    whatsapp_consent_at: string | null; marketing_consent_at: string | null;
  };
  readOnly: boolean;
}) {
  const t = useTranslations();
  const [state, action] = useActionState<FormState, FormData>(updateCustomer, null);
  const fe = state?.fieldErrors ?? {};
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="id" value={customer.id} />
      <fieldset disabled={readOnly} className="contents">
        <Field label={t("auth.fullName")} htmlFor="full_name">
          <Input id="full_name" name="full_name" required minLength={2} maxLength={160} defaultValue={customer.full_name} />
        </Field>
        <Field label={t("register.phone")} htmlFor="phone" error={fe.phone}>
          <Input id="phone" name="phone" type="tel" required defaultValue={customer.phone_e164} />
        </Field>
        <Field label={`${t("auth.email")} (${t("common.optional")})`} htmlFor="email">
          <Input id="email" name="email" type="email" defaultValue={customer.email ?? ""} />
        </Field>
        <Field label={t("register.customerLanguage")} htmlFor="locale">
          <NativeSelect id="locale" name="locale" defaultValue={customer.locale}>
            {locales.map((l) => <option key={l} value={l}>{localeNames[l]}</option>)}
          </NativeSelect>
        </Field>
        <div className="sm:col-span-2">
          <Field label={t("register.notes")} htmlFor="notes">
            <Textarea id="notes" name="notes" rows={3} maxLength={2000} defaultValue={customer.notes ?? ""} />
          </Field>
        </div>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="whatsapp_consent" defaultChecked={Boolean(customer.whatsapp_consent_at)} className="mt-0.5 size-4 accent-[var(--gold)]" />
          {t("customers.whatsappConsent")}
        </label>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="marketing_consent" defaultChecked={Boolean(customer.marketing_consent_at)} className="mt-0.5 size-4 accent-[var(--gold)]" />
          {t("customers.marketingConsent")}
        </label>
        {!readOnly ? (
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <SubmitButton>{t("common.save")}</SubmitButton>
            <FormMessage state={state} />
          </div>
        ) : null}
      </fieldset>
    </form>
  );
}
