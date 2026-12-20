"use client";
import Script from "next/script";
import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Clover, Loader2, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { SubmitButton } from "@/components/ui/submit-button";
import { createClient } from "@/lib/supabase/client";
import { formatMoney, formatTicketNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { publicLuckyPick, publicNumbersAction, publicRegister, type PublicRegisterState } from "../actions";

type State = "reserved" | "taken";
type Campaign = {
  id: string;
  digits: number;
  range_start: number;
  range_end: number;
  ticket_price: number;
  max: number;
  reservationMinutes: number | null;
};

const PAGE = 100;

export function PublicRegistration({
  campaign,
  open,
  initialNumbers,
  methods,
  turnstileSiteKey,
  hasTerms,
  hasPrivacy,
  rangeLabel,
}: {
  campaign: Campaign;
  open: boolean;
  initialNumbers: { number: number; state: State }[];
  methods: { id: string; name: string; instructions: string | null }[];
  turnstileSiteKey: string | null;
  hasTerms: boolean;
  hasPrivacy: boolean;
  rangeLabel: string;
}) {
  const t = useTranslations();
  const d = campaign.digits;
  const pageCount = Math.ceil((campaign.range_end - campaign.range_start + 1) / PAGE);
  const [page, setPage] = useState(0);
  const [states, setStates] = useState<Map<number, State>>(() => new Map(initialNumbers.map((n) => [n.number, n.state])));
  const [selected, setSelected] = useState<number[]>([]);
  const [jump, setJump] = useState("");
  const [loading, startLoading] = useTransition();
  const [state, action] = useActionState<PublicRegisterState, FormData>(publicRegister, null);
  const formRef = useRef<HTMLDivElement>(null);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("+599 9");
  const [email, setEmail] = useState("");
  const [method, setMethod] = useState(methods[0]?.id ?? "");
  const [forOther, setForOther] = useState(false);
  const [buyerName, setBuyerName] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("+599 9");
  const [terms, setTerms] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [consent, setConsent] = useState(false);

  const pageStart = campaign.range_start + page * PAGE;
  const pageEnd = Math.min(campaign.range_end, pageStart + PAGE - 1);
  const fe = state?.fieldErrors ?? {};
  const total = Math.round(selected.length * campaign.ticket_price * 100) / 100;

  // Numbers that the server said were just taken
  const lostNumbers = useMemo(() => new Set(state?.takenNumbers ?? []), [state]);
  const effectiveSelected = selected.filter((n) => !lostNumbers.has(n) && !states.has(n));

  // Live updates through Realtime Broadcast (only number and state are sent)
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`campaign-numbers:${campaign.id}`, { config: { broadcast: { self: false }, private: false } })
      .on("broadcast", { event: "ticket" }, ({ payload }) => {
        const p = payload as { number: number; state: "reserved" | "taken" | "available" };
        setStates((prev) => {
          const next = new Map(prev);
          if (p.state === "available") next.delete(p.number);
          else next.set(p.number, p.state);
          return next;
        });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [campaign.id]);

  function loadPage(p: number, focus?: number) {
    const target = Math.max(0, Math.min(pageCount - 1, p));
    const from = campaign.range_start + target * PAGE;
    startLoading(async () => {
      const rows = await publicNumbersAction(campaign.id, from, Math.min(campaign.range_end, from + PAGE - 1));
      setStates(new Map(rows.map((r) => [r.number, r.state])));
      setPage(target);
      if (focus !== undefined) {
        requestAnimationFrame(() => document.getElementById(`n-${focus}`)?.scrollIntoView({ block: "center", behavior: "smooth" }));
      }
    });
  }

  function toggle(n: number) {
    if (!open) return;
    setSelected((prev) => {
      if (prev.includes(n)) return prev.filter((x) => x !== n);
      if (prev.length >= campaign.max) {
        toast.error(t("errors.tooManyNumbersMax", { max: campaign.max }));
        return prev;
      }
      return [...prev, n].sort((a, b) => a - b);
    });
  }

  function onJump(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d+$/.test(jump)) return;
    const n = Number(jump);
    if (n < campaign.range_start || n > campaign.range_end) {
      toast.error(t("errors.NUMBER_OUT_OF_RANGE"));
      return;
    }
    loadPage(Math.floor((n - campaign.range_start) / PAGE), n);
  }

  function lucky() {
    startLoading(async () => {
      const picked = await publicLuckyPick(campaign.id, 1, selected);
      if (!picked.length) {
        toast.error(t("numbers.noneFree"));
        return;
      }
      const n = picked[0];
      setSelected((prev) => (prev.length >= campaign.max ? prev : [...new Set([...prev, n])].sort((a, b) => a - b)));
      toast.success(t("public.luckyNumber", { number: formatTicketNumber(n, d) }));
      const p = Math.floor((n - campaign.range_start) / PAGE);
      if (p !== page) loadPage(p, n);
    });
  }

  const selectedMethod = methods.find((m) => m.id === method);

  return (
    <>
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg">{t("public.pickTitle")}</CardTitle>
          <p className="text-sm text-muted-foreground">{t("public.pickHint", { range: rangeLabel, max: campaign.max })}</p>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <form onSubmit={onJump} className="flex flex-1 items-center gap-2">
              <Input
                value={jump}
                onChange={(e) => setJump(e.target.value.replace(/\D/g, ""))}
                inputMode="numeric"
                maxLength={d}
                placeholder={"0".repeat(d)}
                aria-label={t("numbers.jump")}
                className="w-28 font-mono"
              />
              <Button type="submit" variant="outline" size="sm"><Search /> {t("public.find")}</Button>
            </form>
            {open ? (
              <Button type="button" variant="outline" size="sm" onClick={lucky} disabled={loading}>
                <Clover /> {t("numbers.lucky")}
              </Button>
            ) : null}
          </div>

          <div className="flex items-center justify-between gap-2">
            <Button variant="outline" size="icon" onClick={() => loadPage(page - 1)} disabled={page === 0 || loading} aria-label={t("numbers.prev")}>
              <ChevronLeft />
            </Button>
            <span className="flex items-center gap-2 font-mono text-sm">
              {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              {formatTicketNumber(pageStart, d)}–{formatTicketNumber(pageEnd, d)}
            </span>
            <Button variant="outline" size="icon" onClick={() => loadPage(page + 1)} disabled={page >= pageCount - 1 || loading} aria-label={t("numbers.next")}>
              <ChevronRight />
            </Button>
          </div>

          <div role="grid" aria-label={t("public.pickTitle")} className={cn("grid grid-cols-5 gap-1.5 sm:grid-cols-10", loading && "opacity-60")}>
            {Array.from({ length: pageEnd - pageStart + 1 }, (_, i) => {
              const n = pageStart + i;
              const st = states.get(n);
              const isSel = selected.includes(n) && !st;
              const label = formatTicketNumber(n, d);
              return (
                <button
                  key={n}
                  id={`n-${n}`}
                  type="button"
                  role="gridcell"
                  aria-selected={isSel}
                  aria-label={`${label} · ${st ? t(`public.state.${st}`) : t("public.state.free")}`}
                  disabled={Boolean(st) || !open}
                  onClick={() => toggle(n)}
                  className={cn(
                    "h-11 rounded-md border font-mono text-sm font-semibold tabular-nums transition",
                    !st && "bg-background hover:border-gold hover:bg-gold/10",
                    st === "reserved" && "cursor-not-allowed border-yellow-400 bg-yellow-300 text-yellow-950",
                    st === "taken" && "cursor-not-allowed border-transparent bg-muted text-muted-foreground line-through",
                    isSel && "border-gold bg-navy text-white ring-2 ring-gold dark:bg-gold dark:text-navy",
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5"><span className="size-3 rounded border bg-background" /> {t("public.state.free")}</span>
            <span className="flex items-center gap-1.5"><span className="size-3 rounded bg-navy ring-1 ring-gold" /> {t("public.state.yours")}</span>
            <span className="flex items-center gap-1.5"><span className="size-3 rounded bg-yellow-300" /> {t("public.state.reserved")}</span>
            <span className="flex items-center gap-1.5"><span className="size-3 rounded bg-muted" /> {t("public.state.taken")}</span>
          </div>
        </CardContent>
      </Card>

      {open ? (
        <div ref={formRef} id="register">
          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-lg">{t("public.formTitle")}</CardTitle></CardHeader>
            <CardContent>
              <form action={action} className="space-y-4">
                <input type="hidden" name="campaign_id" value={campaign.id} />
                <input type="hidden" name="numbers" value={effectiveSelected.join(",")} />
                <div className="hidden" aria-hidden>
                  <label>Website<input name="website" tabIndex={-1} autoComplete="off" defaultValue="" /></label>
                </div>

                <div className="flex min-h-12 flex-wrap gap-2 rounded-md border border-dashed p-2">
                  {selected.length === 0 ? (
                    <span className="self-center text-sm text-muted-foreground">{t("public.noneSelected")}</span>
                  ) : (
                    selected.map((n) => {
                      const lost = lostNumbers.has(n) || states.has(n);
                      return (
                        <span
                          key={n}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-mono text-sm font-semibold",
                            lost ? "bg-destructive/15 text-destructive line-through" : "bg-navy text-white dark:bg-gold dark:text-navy",
                          )}
                        >
                          {formatTicketNumber(n, d)}
                          <button type="button" onClick={() => setSelected((p) => p.filter((x) => x !== n))} aria-label={t("register.removeNumber", { number: formatTicketNumber(n, d) })}>
                            <X className="size-3.5" />
                          </button>
                        </span>
                      );
                    })
                  )}
                </div>
                {selected.some((n) => lostNumbers.has(n) || states.has(n)) ? (
                  <p className="text-sm text-destructive">{t("public.someTaken")}</p>
                ) : null}
                {fe.numbers ? <p className="text-xs text-destructive">{fe.numbers}</p> : null}

                <label className="flex items-start gap-3 rounded-md bg-muted/60 p-3 text-sm">
                  <input type="checkbox" name="for_other" checked={forOther} onChange={(e) => setForOther(e.target.checked)} className="mt-0.5 size-4 accent-[var(--gold)]" />
                  {t("public.forOther")}
                </label>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={forOther ? t("public.participantName") : t("auth.fullName")} htmlFor="full_name" error={fe.full_name}>
                    <Input id="full_name" name="full_name" required minLength={2} maxLength={160} autoComplete={forOther ? "off" : "name"} value={fullName} onChange={(e) => setFullName(e.target.value)} />
                  </Field>
                  <Field label={forOther ? t("public.participantPhone") : t("register.phone")} htmlFor="phone" error={fe.phone}>
                    <Input id="phone" name="phone" type="tel" required autoComplete={forOther ? "off" : "tel"} value={phone} onChange={(e) => setPhone(e.target.value)} />
                  </Field>
                  {forOther ? (
                    <>
                      <Field label={t("public.yourName")} htmlFor="buyer_name" error={fe.buyer_name}>
                        <Input id="buyer_name" name="buyer_name" required minLength={2} maxLength={160} autoComplete="name" value={buyerName} onChange={(e) => setBuyerName(e.target.value)} />
                      </Field>
                      <Field label={t("public.yourPhone")} htmlFor="buyer_phone" error={fe.buyer_phone}>
                        <Input id="buyer_phone" name="buyer_phone" type="tel" required autoComplete="tel" value={buyerPhone} onChange={(e) => setBuyerPhone(e.target.value)} />
                      </Field>
                    </>
                  ) : null}
                  <Field label={`${t("auth.email")} (${t("common.optional")})`} htmlFor="email" error={fe.email}>
                    <Input id="email" name="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                  </Field>
                </div>

                {methods.length ? (
                  <fieldset className="space-y-2">
                    <legend className="mb-2 text-sm font-medium">{t("register.method")}</legend>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {methods.map((m) => (
                        <label key={m.id} className={cn("flex cursor-pointer items-center gap-3 rounded-md border p-3 text-sm", method === m.id && "border-gold bg-gold/10")}>
                          <input type="radio" name="payment_method_id" value={m.id} checked={method === m.id} onChange={() => setMethod(m.id)} className="accent-[var(--gold)]" />
                          {m.name}
                        </label>
                      ))}
                    </div>
                    {selectedMethod?.instructions ? (
                      <p className="whitespace-pre-line rounded-md bg-muted p-3 text-sm text-muted-foreground">{selectedMethod.instructions}</p>
                    ) : null}
                  </fieldset>
                ) : null}

                <div className="space-y-2 text-sm">
                  <label className="flex items-start gap-3">
                    <input type="checkbox" name="terms" checked={terms} onChange={(e) => setTerms(e.target.checked)} required className="mt-0.5 size-4 accent-[var(--gold)]" />
                    <span>{hasTerms ? t("public.acceptTerms") : t("public.acceptRules")}</span>
                  </label>
                  {fe.terms ? <p className="text-xs text-destructive">{fe.terms}</p> : null}
                  <label className="flex items-start gap-3">
                    <input type="checkbox" name="privacy" checked={privacy} onChange={(e) => setPrivacy(e.target.checked)} required className="mt-0.5 size-4 accent-[var(--gold)]" />
                    <span>{hasPrivacy ? t("public.acceptPrivacy") : t("public.acceptData")}</span>
                  </label>
                  {fe.privacy ? <p className="text-xs text-destructive">{fe.privacy}</p> : null}
                  <label className="flex items-start gap-3">
                    <input type="checkbox" name="whatsapp_consent" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-4 accent-[var(--gold)]" />
                    <span>{t("public.whatsappConsent")}</span>
                  </label>
                </div>

                {turnstileSiteKey ? (
                  <>
                    <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer />
                    <div className="cf-turnstile" data-sitekey={turnstileSiteKey} />
                  </>
                ) : null}

                <div className="flex items-baseline justify-between rounded-lg bg-muted p-3">
                  <span className="text-sm text-muted-foreground">
                    {t("register.totalFor", { count: effectiveSelected.length, price: formatMoney(campaign.ticket_price) })}
                  </span>
                  <span className="text-xl font-semibold tabular-nums">{formatMoney(Math.round(effectiveSelected.length * campaign.ticket_price * 100) / 100)}</span>
                </div>
                {campaign.reservationMinutes ? (
                  <p className="text-xs text-muted-foreground">{t("public.reservationNote", { minutes: campaign.reservationMinutes })}</p>
                ) : null}

                <FormMessage state={state ? { ok: false, message: state.message } : null} />
                <SubmitButton variant="gold" size="lg" className="w-full" disabled={effectiveSelected.length === 0} pendingLabel={t("register.registering")}>
                  {t("public.submit")}
                </SubmitButton>
              </form>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {open && selected.length > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 p-3 shadow-lg backdrop-blur">
          <div className="mx-auto flex max-w-3xl items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-mono text-sm font-semibold">{selected.map((n) => formatTicketNumber(n, d)).join(", ")}</p>
              <p className="text-xs text-muted-foreground">{t("register.totalFor", { count: selected.length, price: formatMoney(campaign.ticket_price) })} = {formatMoney(total)}</p>
            </div>
            <Button variant="gold" onClick={() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}>
              {t("public.continue")}
            </Button>
          </div>
        </div>
      ) : null}
    </>
  );
}
