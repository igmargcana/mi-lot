"use client";
import { useActionState, useEffect, useRef, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Field } from "@/components/ui/label";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { localeNames, locales } from "@/i18n/config";
import { addPaymentMethod, saveAppSettings, saveOrganization, togglePaymentMethod } from "./actions";

type Org = {
  name: string; contact_phone: string | null; whatsapp_number: string | null; email: string | null; address: string | null; default_locale: string;
};

export function OrganizationForm({ org }: { org: Org }) {
  const t = useTranslations();
  const [state, action] = useActionState(saveOrganization, null);
  return (
    <form action={action} className="grid gap-4 md:grid-cols-2">
      <Field label={t("settings.orgName")} htmlFor="name">
        <Input id="name" name="name" defaultValue={org.name} required minLength={2} />
      </Field>
      <Field label={t("settings.defaultLanguage")} htmlFor="default_locale">
        <NativeSelect id="default_locale" name="default_locale" defaultValue={org.default_locale}>
          {locales.map((l) => <option key={l} value={l}>{localeNames[l]}</option>)}
        </NativeSelect>
      </Field>
      <Field label={t("settings.contactPhone")} htmlFor="contact_phone">
        <Input id="contact_phone" name="contact_phone" type="tel" defaultValue={org.contact_phone ?? ""} placeholder="+599 9 …" />
      </Field>
      <Field label={t("settings.whatsapp")} htmlFor="whatsapp_number">
        <Input id="whatsapp_number" name="whatsapp_number" type="tel" defaultValue={org.whatsapp_number ?? ""} placeholder="+599 9 …" />
      </Field>
      <Field label={t("settings.email")} htmlFor="email">
        <Input id="email" name="email" type="email" defaultValue={org.email ?? ""} />
      </Field>
      <Field label={t("settings.address")} htmlFor="address">
        <Input id="address" name="address" defaultValue={org.address ?? ""} />
      </Field>
      <div className="flex items-center gap-3 md:col-span-2">
        <SubmitButton>{t("common.save")}</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function AppSettingsForm({ values }: { values: Record<string, unknown> }) {
  const t = useTranslations();
  const [state, action] = useActionState(saveAppSettings, null);
  const durations = ["15", "30", "60", "1440", "2880"];
  const current = String(values.reservation_default_minutes ?? "1440");
  return (
    <form action={action} className="grid gap-4 md:grid-cols-2">
      <Field label={t("settings.reservationDefault")} htmlFor="reservation_default_minutes">
        <NativeSelect id="reservation_default_minutes" name="reservation_default_minutes" defaultValue={current}>
          {durations.map((d) => <option key={d} value={d}>{t(`settings.durations.${d}`)}</option>)}
          {!durations.includes(current) ? <option value={current}>{current} min</option> : null}
        </NativeSelect>
      </Field>
      <Field label={t("settings.retention")} htmlFor="retention_months">
        <Input id="retention_months" name="retention_months" type="number" min={1} max={120} defaultValue={String(values.retention_months ?? 24)} />
      </Field>
      <label className="flex items-center gap-3 text-sm">
        <input type="checkbox" name="mask_phone_on_tickets" defaultChecked={values.mask_phone_on_tickets !== false} className="size-4 accent-[var(--gold)]" />
        {t("settings.maskPhone")}
      </label>
      <label className="flex items-center gap-3 text-sm">
        <input type="checkbox" name="require_mfa_for_admins" defaultChecked={values.require_mfa_for_admins === true} className="size-4 accent-[var(--gold)]" />
        {t("settings.requireMfa")}
      </label>
      <div className="flex items-center gap-3 md:col-span-2">
        <SubmitButton>{t("common.save")}</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function AddPaymentMethodForm() {
  const t = useTranslations();
  const [state, action] = useActionState(addPaymentMethod, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="grid gap-4 rounded-lg border p-4 md:grid-cols-4">
      <Field label={t("settings.methodKind")} htmlFor="kind">
        <NativeSelect id="kind" name="kind" defaultValue="other">
          <option value="cash">{t("settings.kind.cash")}</option>
          <option value="bank_transfer">{t("settings.kind.bank_transfer")}</option>
          <option value="other">{t("settings.kind.other")}</option>
        </NativeSelect>
      </Field>
      <Field label={`${t("settings.methodName")} (Papiamentu)`} htmlFor="name_pap">
        <Input id="name_pap" name="name_pap" required />
      </Field>
      <Field label={`${t("settings.methodName")} (Nederlands)`} htmlFor="name_nl">
        <Input id="name_nl" name="name_nl" />
      </Field>
      <Field label={`${t("settings.methodName")} (English)`} htmlFor="name_en">
        <Input id="name_en" name="name_en" />
      </Field>
      <div className="md:col-span-4">
        <Field label={t("settings.instructions")} htmlFor="instructions">
          <Textarea id="instructions" name="instructions" rows={2} />
        </Field>
      </div>
      <div className="flex items-center gap-3 md:col-span-4">
        <SubmitButton variant="outline">{t("settings.addMethod")}</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function PaymentMethodToggle({ id, active }: { id: string; active: boolean }) {
  const t = useTranslations();
  const [pending, start] = useTransition();
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await togglePaymentMethod(id, !active);
          if (res?.ok) toast.success(res.message);
          else toast.error(res?.message);
        })
      }
    >
      {active ? t("users.deactivate") : t("users.activate")}
    </Button>
  );
}
