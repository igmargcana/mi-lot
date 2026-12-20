"use client";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Field } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { createOrganization } from "../actions";

function slugify(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63);
}

export function SetupForm() {
  const t = useTranslations("setup");
  const [state, action] = useActionState(createOrganization, null);
  const [slug, setSlug] = useState("");
  const [touched, setTouched] = useState(false);
  return (
    <form action={action} className="space-y-4">
      <Field label={t("orgName")} htmlFor="name">
        <Input id="name" name="name" required minLength={2} onChange={(e) => !touched && setSlug(slugify(e.target.value))} />
      </Field>
      <Field label={t("orgSlug")} htmlFor="slug" hint={t("slugHint")}>
        <Input
          id="slug"
          name="slug"
          required
          pattern="[a-z0-9][a-z0-9\-]{1,62}"
          value={slug}
          onChange={(e) => {
            setTouched(true);
            setSlug(e.target.value.toLowerCase());
          }}
        />
      </Field>
      <FormMessage state={state} />
      <SubmitButton className="w-full">{t("create")}</SubmitButton>
    </form>
  );
}
