"use client";
import Link from "next/link";
import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { CheckCircle2, Clover, Copy, Loader2, MessageCircle, Plus, Share2, UserCheck, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FormMessage } from "@/components/ui/form-message";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { SubmitButton } from "@/components/ui/submit-button";
import { formatDateTime, formatMoney, formatTicketNumber } from "@/lib/format";
import { localeNames, locales } from "@/i18n/config";
import { cn } from "@/lib/utils";
import { luckyPickAction, takenNumbersAction } from "../numbers/actions";
import { findCustomerByPhone, registerAction, type FoundCustomer, type RegisterState } from "./actions";

type Campaign = {
  id: string;
  name: string;
  digits: number;
  range_start: number;
  range_end: number;
  ticket_price: number;
  max_numbers_per_registration: number;
};

const DURATIONS = [15, 30, 60, 1440, 2880];
const statusVariant = (s: string) => (s === "paid" ? "success" : s === "partially_paid" || s === "pending" ? "warning" : "secondary");

export function RegisterForm({
  campaign,
  methods,
  initialNumbers,
  initialReserve,
  defaultReserveMinutes,
  uiLocale,
}: {
  campaign: Campaign;
  methods: { id: string; name: string }[];
  initialNumbers: number[];
  initialReserve: boolean;
  defaultReserveMinutes: number;
  uiLocale: string;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [state, action] = useActionState<RegisterState, FormData>(registerAction, null);
  const [pending, start] = useTransition();
  const d = campaign.digits;

  const [numbers, setNumbers] = useState<number[]>(initialNumbers);
  const [taken, setTaken] = useState<Set<number>>(new Set());
  const [numberInput, setNumberInput] = useState("");
  const [phone, setPhone] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [locale, setLocale] = useState("pap");
  const [consent, setConsent] = useState(false);
  const [existing, setExisting] = useState<FoundCustomer | null>(null);
  const [method, setMethod] = useState(methods[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [reserve, setReserve] = useState(initialReserve);
  const [minutes, setMinutes] = useState(String(defaultReserveMinutes));

  const total = Math.round(campaign.ticket_price * numbers.length * 100) / 100;
  const fe = state?.fieldErrors ?? {};

  // Check the numbers that came in from the grid once.
  useEffect(() => {
    if (!initialNumbers.length) return;
    takenNumbersAction(campaign.id, initialNumbers).then((list) => setTaken(new Set(list)));
  }, [campaign.id, initialNumbers]);

  // After a NUMBERS_TAKEN error, mark those chips.
  const takenAll = new Set([...taken, ...(state?.takenNumbers ?? [])]);

  function addNumbers(raw: string) {
    const parts = raw.split(/[\s,;]+/).filter(Boolean);
    const valid: number[] = [];
    for (const p of parts) {
      if (!/^\d+$/.test(p) || p.length > d) {
        toast.error(t("register.badNumber", { value: p }));
        continue;
      }
      const n = Number(p);
      if (n < campaign.range_start || n > campaign.range_end) {
        toast.error(t("errors.NUMBER_OUT_OF_RANGE"));
        continue;
      }
      if (!numbers.includes(n) && !valid.includes(n)) valid.push(n);
    }
    if (!valid.length) return;
    if (numbers.length + valid.length > campaign.max_numbers_per_registration) {
      toast.error(t("errors.tooManyNumbersMax", { max: campaign.max_numbers_per_registration }));
      return;
    }
    setNumbers((prev) => [...prev, ...valid].sort((a, b) => a - b));
    setNumberInput("");
    start(async () => {
      const list = await takenNumbersAction(campaign.id, valid);
      if (list.length) {
        setTaken((prev) => new Set([...prev, ...list]));
        toast.error(t("errors.numbersTakenList", { numbers: list.map((n) => formatTicketNumber(n, d)).join(", ") }));
      }
    });
  }

  function removeNumber(n: number) {
    setNumbers((prev) => prev.filter((x) => x !== n));
    setTaken((prev) => {
      const next = new Set(prev);
      next.delete(n);
      return next;
    });
  }

  function lucky() {
    if (numbers.length >= campaign.max_numbers_per_registration) return;
    start(async () => {
      const res = await luckyPickAction(campaign.id, 1, numbers);
      if (res.ok && res.numbers) setNumbers((prev) => [...prev, ...res.numbers!].sort((a, b) => a - b));
      else toast.error(res.message);
    });
  }

  function lookup() {
    if (phone.replace(/\D/g, "").length < 7) {
      setExisting(null);
      return;
    }
    start(async () => {
      const c = await findCustomerByPhone(phone);
      setExisting(c);
      if (c) {
        setFullName(c.full_name);
        setEmail(c.email ?? "");
        setLocale(c.locale);
        setConsent(c.whatsapp_consent);
      }
    });
  }

  if (state?.ok && state.result) {
    const r = state.result;
    const wa = r.whatsapp;
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <CheckCircle2 className="size-5 text-emerald-600" aria-hidden /> {t("register.doneTitle")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="rounded-xl border-2 border-gold/60 bg-gradient-to-br from-navy to-sidebar p-5 text-white">
            <p className="text-xs uppercase tracking-widest text-gold">{campaign.name}</p>
            <p className="mt-1 font-mono text-sm text-white/70">{r.reference}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {r.numbers.map((n) => (
                <span key={n} className="rounded-md bg-gold px-3 py-1.5 font-mono text-lg font-bold text-navy">{n}</span>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
              <span className="font-semibold">{formatMoney(r.amountDue)}</span>
              <Badge variant={statusVariant(r.paymentStatus)}>{t(`paymentStatus.${r.paymentStatus}`)}</Badge>
              {r.expiresAt ? (
                <span className="text-yellow-200">{t("register.heldUntil", { date: formatDateTime(r.expiresAt, uiLocale) })}</span>
              ) : null}
            </div>
          </div>
          <p className="text-xs text-muted-foreground">{t("register.ticketImageLater")}</p>

          {wa ? (
            <div className="space-y-2">
              <p className="text-sm font-medium">{t("register.sendTitle")}</p>
              <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-md bg-muted p-3 text-sm">{wa.text}</pre>
              <div className="flex flex-wrap gap-2">
                <Button asChild className="bg-[#25D366] text-white hover:bg-[#1ebe5b]">
                  <a href={wa.url} target="_blank" rel="noopener noreferrer"><MessageCircle /> {t("register.openWhatsApp")}</a>
                </Button>
                {typeof navigator !== "undefined" && "share" in navigator ? (
                  <Button variant="outline" onClick={() => navigator.share({ text: wa.text }).catch(() => undefined)}>
                    <Share2 /> {t("register.share")}
                  </Button>
                ) : null}
                <Button
                  variant="outline"
                  onClick={() => navigator.clipboard.writeText(wa.text).then(() => toast.success(t("register.copied")))}
                >
                  <Copy /> {t("register.copy")}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">{t("register.manualNote")}</p>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2 border-t pt-4">
            <Button asChild variant="outline"><Link href={`/registrations/${r.registrationId}`}>{t("register.viewRegistration")}</Link></Button>
            <Button asChild variant="outline"><Link href={`/numbers?campaign=${campaign.id}`}>{t("nav.numbers")}</Link></Button>
            <Button
              variant="gold"
              className="ml-auto"
              onClick={() => {
                router.replace(`/register?campaign=${campaign.id}&n=${Date.now()}`);
              }}
            >
              <Plus /> {t("register.newOne")}
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <form action={action} className="grid gap-4 lg:grid-cols-5">
      <input type="hidden" name="campaign_id" value={campaign.id} />
      <input type="hidden" name="numbers" value={numbers.join(",")} />

      <div className="space-y-4 lg:col-span-3">
        <Card>
          <CardHeader><CardTitle className="text-base">{t("register.numbersTitle")}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="flex gap-2">
              <Input
                value={numberInput}
                onChange={(e) => setNumberInput(e.target.value.replace(/[^\d\s,;]/g, ""))}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === "," || e.key === " ") {
                    e.preventDefault();
                    addNumbers(numberInput);
                  }
                }}
                inputMode="numeric"
                placeholder={t("register.numberPlaceholder", { example: formatTicketNumber(Math.min(campaign.range_end, 7), d) })}
                aria-label={t("register.addNumber")}
                className="font-mono"
              />
              <Button type="button" variant="outline" onClick={() => addNumbers(numberInput)} disabled={!numberInput.trim()}>
                <Plus /> {t("common.add")}
              </Button>
              <Button type="button" variant="outline" onClick={lucky} disabled={pending} aria-label={t("numbers.lucky")}>
                {pending ? <Loader2 className="animate-spin" /> : <Clover />}
                <span className="hidden sm:inline">{t("numbers.lucky")}</span>
              </Button>
            </div>
            <div className="flex min-h-12 flex-wrap gap-2 rounded-md border border-dashed p-2" aria-live="polite">
              {numbers.length === 0 ? (
                <span className="self-center text-sm text-muted-foreground">{t("register.noNumbersYet")}</span>
              ) : (
                numbers.map((n) => (
                  <span
                    key={n}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-mono text-sm font-semibold",
                      takenAll.has(n) ? "bg-destructive/15 text-destructive line-through" : "bg-navy text-white dark:bg-gold dark:text-navy",
                    )}
                  >
                    {formatTicketNumber(n, d)}
                    <button type="button" onClick={() => removeNumber(n)} aria-label={t("register.removeNumber", { number: formatTicketNumber(n, d) })} className="rounded hover:bg-white/20">
                      <X className="size-3.5" />
                    </button>
                  </span>
                ))
              )}
            </div>
            {fe.numbers ? <p className="text-xs text-destructive">{fe.numbers}</p> : null}
            <p className="text-xs text-muted-foreground">
              {t("register.numbersHint", {
                from: formatTicketNumber(campaign.range_start, d),
                to: formatTicketNumber(campaign.range_end, d),
                max: campaign.max_numbers_per_registration,
              })}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">{t("register.customerTitle")}</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label={t("register.phone")} htmlFor="phone" hint={t("register.phoneHint")} error={fe.phone}>
              <Input
                id="phone"
                name="phone"
                type="tel"
                autoComplete="off"
                required
                placeholder="+599 9 …"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setExisting(null);
                }}
                onBlur={lookup}
              />
            </Field>
            <Field label={t("auth.fullName")} htmlFor="full_name" error={fe.full_name}>
              <Input id="full_name" name="full_name" required minLength={2} maxLength={160} value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </Field>
            {existing ? (
              <p className="flex items-center gap-2 text-sm text-emerald-700 sm:col-span-2 dark:text-emerald-300">
                <UserCheck className="size-4" aria-hidden />
                {t("register.existingCustomer")}
                <Link href={`/customers/${existing.id}`} className="underline" target="_blank">{t("numbers.openCustomer")}</Link>
              </p>
            ) : null}
            <Field label={`${t("auth.email")} (${t("common.optional")})`} htmlFor="email" error={fe.email}>
              <Input id="email" name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label={t("register.customerLanguage")} htmlFor="locale">
              <NativeSelect id="locale" name="locale" value={locale} onChange={(e) => setLocale(e.target.value)}>
                {locales.map((l) => <option key={l} value={l}>{localeNames[l]}</option>)}
              </NativeSelect>
            </Field>
            <label className="flex items-start gap-3 text-sm sm:col-span-2">
              <input type="checkbox" name="whatsapp_consent" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-4 accent-[var(--gold)]" />
              {t("register.consent")}
            </label>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-4 lg:col-span-2">
        <Card>
          <CardHeader><CardTitle className="text-base">{t("register.paymentTitle")}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-baseline justify-between rounded-lg bg-muted p-3">
              <span className="text-sm text-muted-foreground">
                {t("register.totalFor", { count: numbers.length, price: formatMoney(campaign.ticket_price) })}
              </span>
              <span className="text-xl font-semibold tabular-nums">{formatMoney(total)}</span>
            </div>

            <label className="flex items-center gap-3 text-sm">
              <input
                type="checkbox"
                name="reserve"
                checked={reserve}
                onChange={(e) => {
                  setReserve(e.target.checked);
                  if (e.target.checked) setAmount("");
                }}
                className="size-4 accent-[var(--gold)]"
              />
              {t("register.reserveToggle")}
            </label>
            {reserve ? (
              <Field label={t("register.holdFor")} htmlFor="reserve_minutes" hint={t("register.reserveHint")}>
                <NativeSelect id="reserve_minutes" name="reserve_minutes" value={minutes} onChange={(e) => setMinutes(e.target.value)}>
                  {[...new Set([...DURATIONS, defaultReserveMinutes])].sort((a, b) => a - b).map((m) => (
                    <option key={m} value={m}>
                      {DURATIONS.includes(m) ? t(`settings.durations.${m}`) : t("campaigns.minutes", { minutes: m })}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            ) : null}

            <Field label={t("register.method")} htmlFor="payment_method_id">
              <NativeSelect id="payment_method_id" name="payment_method_id" value={method} onChange={(e) => setMethod(e.target.value)}>
                <option value="">{t("common.none")}</option>
                {methods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </NativeSelect>
            </Field>
            {!reserve ? (
              <>
                <Field label={t("register.amountReceived")} htmlFor="amount" error={fe.amount} hint={t("register.amountHint")}>
                  <div className="flex gap-2">
                    <Input
                      id="amount"
                      name="amount"
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={total}
                      step="0.01"
                      placeholder="0.00"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                    />
                    <Button type="button" variant="outline" onClick={() => setAmount(total.toFixed(2))} disabled={total === 0}>
                      {t("register.fullAmount")}
                    </Button>
                  </div>
                </Field>
                {Number(amount) > 0 ? (
                  <Field label={t("register.paymentReference")} htmlFor="payment_reference">
                    <Input id="payment_reference" name="payment_reference" maxLength={120} value={reference} onChange={(e) => setReference(e.target.value)} />
                  </Field>
                ) : null}
              </>
            ) : null}
            <Field label={t("register.notes")} htmlFor="notes">
              <Textarea id="notes" name="notes" rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>

            <FormMessage state={state && !state.ok ? { ok: false, message: state.message } : null} />
            <SubmitButton
              variant="gold"
              size="lg"
              className="w-full"
              disabled={numbers.length === 0 || [...takenAll].some((n) => numbers.includes(n))}
              pendingLabel={t("register.registering")}
            >
              {reserve ? t("register.submitReserve") : t("register.submit")}
            </SubmitButton>
          </CardContent>
        </Card>
      </div>
    </form>
  );
}
