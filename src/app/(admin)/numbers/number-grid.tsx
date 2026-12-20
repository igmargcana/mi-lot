"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Clover, Hourglass, Loader2, Lock, LockOpen, Search, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, NativeSelect } from "@/components/ui/input";
import { Modal } from "@/components/ui/dialog";
import { Field } from "@/components/ui/label";
import { createClient } from "@/lib/supabase/client";
import { formatDateTime, formatMoney, formatTicketNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { blockNumbersAction, luckyPickAction, unblockNumbersAction } from "./actions";

export type GridTicket = {
  id: string;
  number: number;
  number_label: string;
  status: "reserved" | "registered" | "paid" | "blocked";
  block_reason: string | null;
  registration: {
    id: string;
    reference_code: string;
    payment_status: string;
    amount_due: number;
    amount_paid: number;
    created_at: string;
    customer: { id: string; full_name: string; phone_e164: string } | null;
    reservation: { expires_at: string; state: string } | null;
  } | null;
};

type CellState = "available" | GridTicket["status"];

const STATE_CLASSES: Record<CellState, string> = {
  available: "bg-muted text-foreground hover:bg-muted/70 border-border",
  reserved: "bg-yellow-300 text-yellow-950 border-yellow-400",
  registered: "bg-orange-500 text-white border-orange-600",
  paid: "bg-emerald-600 text-white border-emerald-700",
  blocked: "bg-red-600 text-white border-red-700",
};
const DOT: Record<CellState, string> = {
  available: "bg-muted border",
  reserved: "bg-yellow-300",
  registered: "bg-orange-500",
  paid: "bg-emerald-600",
  blocked: "bg-red-600",
};

const paymentVariant = (s: string) =>
  s === "paid" ? "success" : s === "partially_paid" || s === "pending" ? "warning" : s === "refunded" ? "danger" : "secondary";

export function NumberGrid({
  campaign,
  tickets,
  filter,
  page,
  pageCount,
  pageStart,
  pageEnd,
  filteredTotal,
  focus,
  counts,
  canSell,
  isAdmin,
}: {
  campaign: { id: string; status: string; digits: number; range_start: number; range_end: number; max_numbers_per_registration: number };
  tickets: GridTicket[];
  filter: GridTicket["status"] | null;
  page: number;
  pageCount: number;
  pageStart: number;
  pageEnd: number;
  filteredTotal: number;
  focus: number | null;
  counts: Record<CellState, number>;
  canSell: boolean;
  isAdmin: boolean;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [selected, setSelected] = useState<Map<number, "available" | "blocked">>(new Map());
  const [panel, setPanel] = useState<GridTicket | null>(null);
  const [jump, setJump] = useState("");
  const [luckyCount, setLuckyCount] = useState("1");
  const [blockOpen, setBlockOpen] = useState(false);
  const [blockReason, setBlockReason] = useState("");
  const [live, setLive] = useState(false);
  const focusRef = useRef<HTMLButtonElement>(null);
  const d = campaign.digits;
  const open = campaign.status === "active" || campaign.status === "paused";

  const byNumber = useMemo(() => new Map(tickets.map((tk) => [tk.number, tk])), [tickets]);

  // Live updates: any change to this campaign's tickets refreshes the page data (RLS applies).
  useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const channel = supabase
      .channel(`numbers:${campaign.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "tickets", filter: `campaign_id=eq.${campaign.id}` }, () => {
        clearTimeout(timer);
        timer = setTimeout(() => router.refresh(), 300);
      })
      .subscribe((status) => setLive(status === "SUBSCRIBED"));
    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [campaign.id, router]);

  // Numbers that became taken since they were selected drop out of the selection.
  const effectiveSelected = useMemo(() => {
    const next = new Map(selected);
    for (const [n, kind] of selected) {
      const tk = byNumber.get(n);
      if (kind === "available" && tk) next.delete(n);
      if (kind === "blocked" && n >= pageStart && n <= pageEnd && tk?.status !== "blocked" && !filter) next.delete(n);
    }
    return next;
  }, [selected, byNumber, pageStart, pageEnd, filter]);

  useEffect(() => {
    focusRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [focus, page]);

  const cells: { number: number; ticket: GridTicket | null }[] = filter
    ? tickets.map((tk) => ({ number: tk.number, ticket: tk }))
    : Array.from({ length: pageEnd - pageStart + 1 }, (_, i) => ({ number: pageStart + i, ticket: byNumber.get(pageStart + i) ?? null }));

  const selectedList = [...effectiveSelected.keys()].sort((a, b) => a - b);
  const allAvailable = selectedList.length > 0 && selectedList.every((n) => effectiveSelected.get(n) === "available");
  const allBlocked = selectedList.length > 0 && selectedList.every((n) => effectiveSelected.get(n) === "blocked");

  function toggle(n: number, kind: "available" | "blocked") {
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(n)) next.delete(n);
      else {
        if (kind === "available" && [...next.values()].filter((k) => k === "available").length >= 500) return prev;
        next.set(n, kind);
      }
      return next;
    });
  }

  function onCell(n: number, tk: GridTicket | null) {
    if (!tk) {
      if (canSell || isAdmin) toggle(n, "available");
      return;
    }
    if (tk.status === "blocked" && isAdmin) {
      toggle(n, "blocked");
      return;
    }
    setPanel(tk);
  }

  function href(params: Record<string, string | number | null>) {
    const p = new URLSearchParams({ campaign: campaign.id });
    if (filter) p.set("status", filter);
    for (const [k, v] of Object.entries(params)) {
      if (v === null) p.delete(k);
      else p.set(k, String(v));
    }
    return `/numbers?${p.toString()}`;
  }

  function onJump(e: React.FormEvent) {
    e.preventDefault();
    const raw = jump.trim();
    if (!/^\d+$/.test(raw)) return;
    const n = Number(raw);
    if (n < campaign.range_start || n > campaign.range_end) {
      toast.error(t("errors.NUMBER_OUT_OF_RANGE"));
      return;
    }
    const p = Math.floor((n - campaign.range_start) / 100);
    router.push(`/numbers?campaign=${campaign.id}&page=${p}&focus=${n}`);
  }

  function onLucky() {
    start(async () => {
      const res = await luckyPickAction(campaign.id, Number(luckyCount) || 1, selectedList);
      if (!res.ok || !res.numbers) {
        toast.error(res.message);
        return;
      }
      setSelected((prev) => {
        const next = new Map([...prev].filter(([, k]) => k === "available"));
        for (const n of res.numbers!) next.set(n, "available");
        return next;
      });
      toast.success(t("numbers.luckyPicked", { numbers: res.numbers.map((n) => formatTicketNumber(n, d)).join(", ") }));
    });
  }

  function onBlock(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const res = await blockNumbersAction(campaign.id, selectedList, blockReason, d);
      if (res.ok) {
        toast.success(res.message);
        setSelected(new Map());
        setBlockOpen(false);
        setBlockReason("");
        router.refresh();
      } else toast.error(res.message);
    });
  }

  function onRelease(numbers: number[]) {
    start(async () => {
      const res = await unblockNumbersAction(campaign.id, numbers);
      if (res.ok) {
        toast.success(res.message);
        setSelected(new Map());
        setPanel(null);
        router.refresh();
      } else toast.error(res.message);
    });
  }

  const registerHref = (reserve: boolean) =>
    `/register?campaign=${campaign.id}&numbers=${selectedList.join(",")}${reserve ? "&reserve=1" : ""}`;

  return (
    <div className="space-y-4">
      {/* Legend and filters */}
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={`/numbers?campaign=${campaign.id}`}
          aria-current={!filter ? "page" : undefined}
          className={cn("flex items-center gap-2 rounded-full border px-3 py-1 text-sm", !filter ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent")}
        >
          <span className={cn("size-2.5 rounded-full", DOT.available)} aria-hidden />
          {t("numbers.legend.all")} · {counts.available.toLocaleString("en-US")} {t("numbers.legend.free")}
        </Link>
        {(["reserved", "registered", "paid", "blocked"] as const).map((s) => (
          <Link
            key={s}
            href={`/numbers?campaign=${campaign.id}&status=${s}`}
            aria-current={filter === s ? "page" : undefined}
            className={cn("flex items-center gap-2 rounded-full border px-3 py-1 text-sm", filter === s ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent")}
          >
            <span className={cn("size-2.5 rounded-full", DOT[s])} aria-hidden />
            {t(`numbers.legend.${s}`)} · {counts[s].toLocaleString("en-US")}
          </Link>
        ))}
        <span className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite">
          <span className={cn("size-2 rounded-full", live ? "bg-emerald-500" : "bg-muted-foreground/40")} aria-hidden />
          {live ? t("numbers.live") : t("numbers.connecting")}
        </span>
      </div>

      {/* Navigation */}
      <div className="flex flex-wrap items-center gap-2">
        <form onSubmit={onJump} className="flex items-center gap-2">
          <Input
            value={jump}
            onChange={(e) => setJump(e.target.value.replace(/\D/g, ""))}
            inputMode="numeric"
            maxLength={d}
            placeholder={"0".repeat(d)}
            aria-label={t("numbers.jump")}
            className="w-28 font-mono"
          />
          <Button type="submit" variant="outline" size="sm"><Search /> {t("numbers.go")}</Button>
        </form>
        <div className="ml-auto flex items-center gap-1">
          <Button asChild variant="outline" size="icon" aria-label={t("numbers.prev")} className={cn(page <= 0 && "pointer-events-none opacity-50")}>
            <Link href={href({ page: Math.max(0, page - 1), focus: null })} aria-disabled={page <= 0}><ChevronLeft /></Link>
          </Button>
          {!filter && pageCount <= 200 ? (
            <NativeSelect
              aria-label={t("numbers.page")}
              className="w-auto font-mono"
              value={page}
              onChange={(e) => router.push(href({ page: e.target.value, focus: null }))}
            >
              {Array.from({ length: pageCount }, (_, i) => {
                const a = campaign.range_start + i * 100;
                const b = Math.min(campaign.range_end, a + 99);
                return <option key={i} value={i}>{formatTicketNumber(a, d)}–{formatTicketNumber(b, d)}</option>;
              })}
            </NativeSelect>
          ) : (
            <span className="px-2 text-sm tabular-nums text-muted-foreground">
              {filter
                ? t("numbers.pageOf", { page: page + 1, pages: pageCount })
                : `${formatTicketNumber(pageStart, d)}–${formatTicketNumber(pageEnd, d)}`}
            </span>
          )}
          <Button asChild variant="outline" size="icon" aria-label={t("numbers.next")} className={cn(page >= pageCount - 1 && "pointer-events-none opacity-50")}>
            <Link href={href({ page: Math.min(pageCount - 1, page + 1), focus: null })} aria-disabled={page >= pageCount - 1}><ChevronRight /></Link>
          </Button>
        </div>
      </div>

      {filter && filteredTotal === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">{t("numbers.noneInStatus")}</p>
      ) : (
        <div role="grid" aria-label={t("nav.numbers")} className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
          {cells.map(({ number: n, ticket: tk }) => {
            const state: CellState = tk?.status ?? "available";
            const isSel = effectiveSelected.has(n);
            const label = tk?.number_label ?? formatTicketNumber(n, d);
            return (
              <button
                key={n}
                ref={focus === n ? focusRef : undefined}
                type="button"
                role="gridcell"
                aria-selected={isSel}
                aria-label={`${label} · ${t(`numbers.legend.${state === "available" ? "free" : state}`)}`}
                onClick={() => onCell(n, tk)}
                className={cn(
                  "h-11 rounded-md border font-mono text-sm font-medium tabular-nums transition",
                  STATE_CLASSES[state],
                  isSel && "bg-navy text-white ring-2 ring-gold ring-offset-1 ring-offset-background dark:bg-gold dark:text-navy",
                  focus === n && !isSel && "ring-2 ring-primary ring-offset-1",
                  state === "available" && !canSell && !isAdmin && "cursor-default",
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}

      {/* Selection toolbar */}
      {(canSell || isAdmin) ? (
        <div className="sticky bottom-20 z-20 rounded-xl border bg-card/95 p-3 shadow-lg backdrop-blur md:bottom-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              <Input
                type="number"
                min={1}
                max={Math.min(100, campaign.max_numbers_per_registration)}
                value={luckyCount}
                onChange={(e) => setLuckyCount(e.target.value)}
                aria-label={t("numbers.luckyCount")}
                className="h-9 w-16"
              />
              <Button variant="outline" size="sm" onClick={onLucky} disabled={pending}>
                {pending ? <Loader2 className="animate-spin" /> : <Clover />} {t("numbers.lucky")}
              </Button>
            </div>
            <span className="text-sm text-muted-foreground">{t("numbers.selected", { count: selectedList.length })}</span>
            {selectedList.length ? (
              <Button variant="ghost" size="sm" onClick={() => setSelected(new Map())}><X /> {t("numbers.clear")}</Button>
            ) : null}
            <div className="ml-auto flex flex-wrap gap-2">
              {canSell ? (
                <>
                  <Button asChild size="sm" variant="outline" className={cn(!(allAvailable && open) && "pointer-events-none opacity-50")}>
                    <Link href={registerHref(true)} aria-disabled={!(allAvailable && open)}><Hourglass /> {t("numbers.reserve")}</Link>
                  </Button>
                  <Button asChild size="sm" className={cn(!(allAvailable && open) && "pointer-events-none opacity-50")}>
                    <Link href={registerHref(false)} aria-disabled={!(allAvailable && open)}><UserPlus /> {t("numbers.register")}</Link>
                  </Button>
                </>
              ) : null}
              {isAdmin ? (
                <>
                  <Button size="sm" variant="outline" disabled={!allAvailable || pending} onClick={() => setBlockOpen(true)}>
                    <Lock /> {t("numbers.block")}
                  </Button>
                  <Button size="sm" variant="outline" disabled={!allBlocked || pending} onClick={() => onRelease(selectedList)}>
                    <LockOpen /> {t("numbers.release")}
                  </Button>
                </>
              ) : null}
            </div>
          </div>
          {selectedList.length ? (
            <p className="mt-2 max-h-16 overflow-y-auto font-mono text-xs text-muted-foreground">
              {selectedList.map((n) => formatTicketNumber(n, d)).join(", ")}
            </p>
          ) : null}
          {!open && canSell ? <p className="mt-2 text-xs text-muted-foreground">{t("numbers.notOpen")}</p> : null}
        </div>
      ) : null}

      <Modal open={blockOpen} onOpenChange={setBlockOpen} title={t("numbers.blockTitle", { count: selectedList.length })} description={t("numbers.blockHint")} closeLabel={t("common.close")}>
        <form onSubmit={onBlock} className="space-y-4">
          <Field label={t("numbers.blockReason")} htmlFor="block_reason">
            <Input id="block_reason" value={blockReason} onChange={(e) => setBlockReason(e.target.value)} maxLength={300} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setBlockOpen(false)}>{t("common.cancel")}</Button>
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : <Lock />} {t("numbers.block")}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={panel !== null}
        onOpenChange={(o) => !o && setPanel(null)}
        side="right"
        title={panel ? t("numbers.panelTitle", { number: panel.number_label }) : ""}
        closeLabel={t("common.close")}
      >
        {panel ? (
          <div className="space-y-4 text-sm">
            <Badge className={cn("border-0", STATE_CLASSES[panel.status])}>{t(`numbers.legend.${panel.status}`)}</Badge>
            {panel.status === "blocked" ? (
              <>
                <p>{panel.block_reason || t("numbers.noReason")}</p>
                {isAdmin ? (
                  <Button variant="outline" disabled={pending} onClick={() => onRelease([panel.number])}>
                    <LockOpen /> {t("numbers.release")}
                  </Button>
                ) : null}
              </>
            ) : panel.registration ? (
              <>
                <dl className="grid grid-cols-2 gap-3">
                  <div className="col-span-2">
                    <dt className="text-xs text-muted-foreground">{t("dashboard.customer")}</dt>
                    <dd className="font-medium">{panel.registration.customer?.full_name}</dd>
                    <dd className="text-muted-foreground">{panel.registration.customer?.phone_e164}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">{t("dashboard.reference")}</dt>
                    <dd className="font-mono">{panel.registration.reference_code}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">{t("dashboard.status")}</dt>
                    <dd>
                      <Badge variant={paymentVariant(panel.registration.payment_status)}>
                        {t(`paymentStatus.${panel.registration.payment_status}`)}
                      </Badge>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">{t("registrations.amountDue")}</dt>
                    <dd className="tabular-nums">{formatMoney(panel.registration.amount_due)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">{t("registrations.amountPaid")}</dt>
                    <dd className="tabular-nums">{formatMoney(panel.registration.amount_paid)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">{t("dashboard.date")}</dt>
                    <dd>{formatDateTime(panel.registration.created_at, locale)}</dd>
                  </div>
                  {panel.status === "reserved" && panel.registration.reservation ? (
                    <div>
                      <dt className="text-xs text-muted-foreground">{t("dashboard.expires")}</dt>
                      <dd className="text-amber-700 dark:text-amber-300">{formatDateTime(panel.registration.reservation.expires_at, locale)}</dd>
                    </div>
                  ) : null}
                </dl>
                <div className="flex flex-wrap gap-2">
                  <Button asChild>
                    <Link href={`/registrations/${panel.registration.id}`}>{t("numbers.openRegistration")}</Link>
                  </Button>
                  {panel.registration.customer ? (
                    <Button asChild variant="outline">
                      <Link href={`/customers/${panel.registration.customer.id}`}>{t("numbers.openCustomer")}</Link>
                    </Button>
                  ) : null}
                </div>
              </>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
