"use client";
import { useActionState, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Copy, Share2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { SubmitButton } from "@/components/ui/submit-button";
import { uploadProofAction } from "../../../actions";

const subscribeNoop = () => () => {};

export function ProofUpload({ reference, token, outstanding, disabled }: { reference: string; token: string; outstanding: number; disabled: boolean }) {
  const t = useTranslations();
  const [state, action] = useActionState(uploadProofAction, null);
  const [amount, setAmount] = useState(outstanding.toFixed(2));
  if (state?.ok) return <FormMessage state={state} />;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="reference" value={reference} />
      <input type="hidden" name="k" value={token} />
      <p className="text-sm text-muted-foreground">{t("public.proofHelp")}</p>
      <Field label={t("registrations.amount")} htmlFor="proof-amount">
        <Input id="proof-amount" name="amount" type="number" inputMode="decimal" min={0.01} step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      <Field label={t("public.proofFile")} htmlFor="proof-file">
        <Input id="proof-file" name="file" type="file" required accept="image/png,image/jpeg,image/webp,application/pdf" />
      </Field>
      <p className="text-xs text-muted-foreground">{t("public.proofRules")}</p>
      <FormMessage state={state} />
      <SubmitButton variant="outline" className="w-full" disabled={disabled} pendingLabel={t("public.uploading")}>
        <Upload /> {t("public.proofSubmit")}
      </SubmitButton>
      {disabled ? <p className="text-xs text-muted-foreground">{t("public.proofLimit")}</p> : null}
    </form>
  );
}

export function ShareCampaign({ url, title }: { url: string; title: string }) {
  const t = useTranslations();
  const canShare = useSyncExternalStore(subscribeNoop, () => typeof navigator.share === "function", () => false);
  return (
    <div className="flex gap-2">
      <Button
        type="button"
        variant="outline"
        className="flex-1"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            toast.success(t("public.linkCopied"));
          } catch {
            toast.error(t("errors.generic"));
          }
        }}
      >
        <Copy /> {t("public.copyLink")}
      </Button>
      {canShare ? (
        <Button type="button" variant="outline" className="flex-1" onClick={() => navigator.share({ title, url }).catch(() => {})}>
          <Share2 /> {t("public.share")}
        </Button>
      ) : null}
    </div>
  );
}
