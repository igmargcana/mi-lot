"use client";
import { useActionState, useState, useSyncExternalStore, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Ban, Check, Copy, Hourglass, Loader2, MessageCircle, Share2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { FormMessage, type FormState } from "@/components/ui/form-message";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { SubmitButton } from "@/components/ui/submit-button";
import { cancelRegistrationAction, extendReservationAction, recordPaymentAction, reviewPaymentAction } from "../actions";

const subscribeNoop = () => () => {};

function nowCuracaoInput() {
  return new Date(Date.now() - 4 * 3600 * 1000).toISOString().slice(0, 16);
}

export function PaymentForm({
  registrationId,
  outstanding,
  methods,
  defaultMethod,
}: {
  registrationId: string;
  outstanding: number;
  methods: { id: string; name: string }[];
  defaultMethod: string | null;
}) {
  const t = useTranslations();
  const [state, action] = useActionState<FormState, FormData>(recordPaymentAction, null);
  const [amount, setAmount] = useState(outstanding > 0 ? outstanding.toFixed(2) : "");
  const [paidAt] = useState(nowCuracaoInput);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="registration_id" value={registrationId} />
      <Field label={t("registrations.amount")} htmlFor="amount">
        <Input id="amount" name="amount" type="number" inputMode="decimal" min={0.01} step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      <Field label={t("register.method")} htmlFor="method_id">
        <NativeSelect id="method_id" name="method_id" defaultValue={defaultMethod ?? methods[0]?.id ?? ""}>
          <option value="">{t("common.none")}</option>
          {methods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </NativeSelect>
      </Field>
      <Field label={t("registrations.paidAt")} htmlFor="paid_at" hint={t("campaigns.curacaoTime")}>
        <Input id="paid_at" name="paid_at" type="datetime-local" required defaultValue={paidAt} suppressHydrationWarning />
      </Field>
      <Field label={t("register.paymentReference")} htmlFor="reference">
        <Input id="reference" name="reference" maxLength={120} />
      </Field>
      <div className="sm:col-span-2">
        <Field label={t("register.notes")} htmlFor="pay_notes">
          <Textarea id="pay_notes" name="notes" rows={2} maxLength={1000} />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <SubmitButton variant="gold">{t("registrations.recordPayment")}</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function RegistrationActions({
  registrationId,
  canCancel,
  canExtend,
}: {
  registrationId: string;
  canCancel: boolean;
  canExtend: boolean;
}) {
  const t = useTranslations();
  const [pending, start] = useTransition();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [extendOpen, setExtendOpen] = useState(false);
  const [hours, setHours] = useState("24");

  return (
    <div className="flex flex-wrap gap-2">
      {canExtend ? (
        <Button variant="outline" onClick={() => setExtendOpen(true)} disabled={pending}>
          <Hourglass /> {t("registrations.extend")}
        </Button>
      ) : null}
      {canCancel ? (
        <Button variant="outline" className="text-destructive" onClick={() => setCancelOpen(true)} disabled={pending}>
          <Ban /> {t("registrations.cancel")}
        </Button>
      ) : null}

      <Modal open={extendOpen} onOpenChange={setExtendOpen} title={t("registrations.extendTitle")} description={t("registrations.extendHint")} closeLabel={t("common.close")}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const res = await extendReservationAction(registrationId, Number(hours));
              if (res?.ok) {
                toast.success(res.message);
                setExtendOpen(false);
              } else toast.error(res?.message ?? t("errors.generic"));
            });
          }}
        >
          <Field label={t("registrations.extendBy")} htmlFor="hours">
            <NativeSelect id="hours" value={hours} onChange={(e) => setHours(e.target.value)}>
              {[1, 6, 24, 48, 72, 168].map((h) => (
                <option key={h} value={h}>{t("registrations.hoursFromNow", { hours: h })}</option>
              ))}
            </NativeSelect>
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setExtendOpen(false)}>{t("common.cancel")}</Button>
            <Button type="submit" variant="gold" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : <Hourglass />} {t("registrations.extend")}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={cancelOpen} onOpenChange={setCancelOpen} title={t("registrations.cancelTitle")} description={t("registrations.cancelHint")} closeLabel={t("common.close")}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const res = await cancelRegistrationAction(registrationId, reason);
              if (res?.ok) {
                toast.success(res.message);
                setCancelOpen(false);
              } else toast.error(res?.message ?? t("errors.generic"));
            });
          }}
        >
          <Field label={t("registrations.reason")} htmlFor="reason">
            <Textarea id="reason" value={reason} onChange={(e) => setReason(e.target.value)} required maxLength={500} rows={3} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCancelOpen(false)}>{t("common.back")}</Button>
            <Button type="submit" variant="destructive" disabled={pending || !reason.trim()}>
              {pending ? <Loader2 className="animate-spin" /> : <Ban />} {t("registrations.cancel")}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function WhatsAppButtons({ url, text }: { url: string; text: string }) {
  const t = useTranslations();
  const canShare = useSyncExternalStore(subscribeNoop, () => "share" in navigator, () => false);
  return (
    <div className="flex flex-wrap gap-2">
      <Button asChild className="bg-[#25D366] text-white hover:bg-[#1ebe5b]">
        <a href={url} target="_blank" rel="noopener noreferrer"><MessageCircle /> {t("register.openWhatsApp")}</a>
      </Button>
      {canShare ? (
        <Button variant="outline" onClick={() => navigator.share({ text }).catch(() => undefined)}>
          <Share2 /> {t("register.share")}
        </Button>
      ) : null}
      <Button variant="outline" onClick={() => navigator.clipboard.writeText(text).then(() => toast.success(t("register.copied")))}>
        <Copy /> {t("register.copy")}
      </Button>
    </div>
  );
}

/** Approve or reject a payment proof that a customer uploaded. Only approved proofs count as paid. */
export function ProofReview({ paymentId, registrationId }: { paymentId: string; registrationId: string }) {
  const t = useTranslations();
  const [pending, start] = useTransition();
  const run = (approve: boolean) =>
    start(async () => {
      const res = await reviewPaymentAction(paymentId, registrationId, approve);
      if (res?.ok) toast.success(res.message);
      else toast.error(res?.message ?? t("errors.generic"));
    });
  return (
    <span className="flex gap-1">
      <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => run(true)}>
        {pending ? <Loader2 className="animate-spin" /> : <Check />} {t("registrations.approve")}
      </Button>
      <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => run(false)}>
        <X /> {t("registrations.reject")}
      </Button>
    </span>
  );
}
