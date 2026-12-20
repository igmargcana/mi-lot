"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Field } from "@/components/ui/label";
import { Input, NativeSelect } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { inviteMember } from "./actions";

export function InviteForm() {
  const t = useTranslations();
  const [state, action] = useActionState(inviteMember, null);
  const [role, setRole] = useState("sales_agent");
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);
  return (
    <form ref={formRef} action={action} className="grid gap-4 md:grid-cols-[1fr_14rem_auto] md:items-end">
      <Field label={t("users.email")} htmlFor="invite-email">
        <Input id="invite-email" name="email" type="email" required autoComplete="off" />
      </Field>
      <Field label={t("users.role")} htmlFor="invite-role">
        <NativeSelect id="invite-role" name="role" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="admin">{t("roles.admin")}</option>
          <option value="sales_agent">{t("roles.sales_agent")}</option>
          <option value="viewer">{t("roles.viewer")}</option>
        </NativeSelect>
      </Field>
      <SubmitButton>{t("users.invite")}</SubmitButton>
      <p className="text-xs text-muted-foreground md:col-span-3">
        {t(`users.roleHelp.${role}`)} {t("users.inviteHint")}
      </p>
      <div className="md:col-span-3">
        <FormMessage state={state} />
      </div>
    </form>
  );
}
