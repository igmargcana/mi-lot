import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ChevronLeft, ChevronRight, Contact, Search } from "lucide-react";
import { requireStaff } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { listCampaignOptions } from "@/lib/campaigns";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { formatPhone } from "@/lib/phone";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, NativeSelect } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";

const PAGE = 50;
const STATUSES = ["pending", "partially_paid", "paid", "cancelled", "refunded"] as const;
type Status = (typeof STATUSES)[number];

export async function generateMetadata() {
  const t = await getTranslations("nav");
  return { title: t("customers") };
}

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

export default async function CustomersPage({ searchParams }: PageProps<"/customers">) {
  const session = await requireStaff();
  const t = await getTranslations();
  const locale = await getLocale();
  const sp = await searchParams;
  const supabase = await createClient();

  const q = str(sp.q).trim().slice(0, 100);
  const campaigns = await listCampaignOptions(supabase, session.org.id);
  const campaign = campaigns.find((c) => c.id === str(sp.campaign))?.id ?? "";
  const status = (STATUSES as readonly string[]).includes(str(sp.status)) ? (str(sp.status) as Status) : "";
  const from = isDate(str(sp.from)) ? str(sp.from) : "";
  const to = isDate(str(sp.to)) ? str(sp.to) : "";
  const page = Math.max(0, Math.trunc(Number(sp.page ?? 0)) || 0);

  const { data, error } = await supabase.rpc("search_customers", {
    p_org: session.org.id,
    p_query: q || undefined,
    p_campaign: campaign || undefined,
    p_payment_status: status || undefined,
    p_from: from || undefined,
    p_to: to || undefined,
    p_limit: PAGE,
    p_offset: page * PAGE,
  });
  const rows = data ?? [];
  const total = Number(rows[0]?.total_count ?? 0);
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const filtered = Boolean(q || campaign || status || from || to);

  const pageHref = (p: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (campaign) params.set("campaign", campaign);
    if (status) params.set("status", status);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    params.set("page", String(p));
    return `/customers?${params.toString()}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t("nav.customers")} description={t("customers.subtitle")} />

      <Card>
        <CardContent className="p-4">
          <form method="get" className="grid gap-3 md:grid-cols-6">
            <div className="md:col-span-2">
              <label htmlFor="q" className="sr-only">{t("common.search")}</label>
              <Input id="q" name="q" defaultValue={q} placeholder={t("customers.searchPlaceholder")} />
            </div>
            <NativeSelect name="campaign" defaultValue={campaign} aria-label={t("dashboard.campaign")}>
              <option value="">{t("customers.allCampaigns")}</option>
              {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </NativeSelect>
            <NativeSelect name="status" defaultValue={status} aria-label={t("dashboard.paymentStatus")}>
              <option value="">{t("customers.allStatuses")}</option>
              {STATUSES.map((s) => <option key={s} value={s}>{t(`paymentStatus.${s}`)}</option>)}
            </NativeSelect>
            <div className="flex gap-2 md:col-span-2">
              <Input type="date" name="from" defaultValue={from} aria-label={t("customers.from")} />
              <Input type="date" name="to" defaultValue={to} aria-label={t("customers.to")} />
            </div>
            <div className="flex gap-2 md:col-span-6">
              <Button type="submit"><Search /> {t("common.search")}</Button>
              {filtered ? <Button asChild variant="ghost"><Link href="/customers">{t("customers.reset")}</Link></Button> : null}
              <span className="ml-auto self-center text-sm text-muted-foreground">{t("customers.count", { count: formatNumber(total) })}</span>
            </div>
          </form>
        </CardContent>
      </Card>

      {error ? (
        <p role="alert" className="text-sm text-destructive">{t("errors.generic")}</p>
      ) : rows.length === 0 ? (
        <EmptyState icon={Contact} title={filtered ? t("customers.noMatch") : t("customers.empty")} description={filtered ? undefined : t("customers.emptyHint")} />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <THead>
                <TR>
                  <TH>{t("auth.fullName")}</TH>
                  <TH>{t("register.phone")}</TH>
                  <TH className="text-right">{t("customers.registrations")}</TH>
                  <TH className="text-right">{t("dashboard.tickets")}</TH>
                  <TH className="text-right">{t("registrations.amountPaid")}</TH>
                  <TH className="text-right">{t("registrations.outstanding")}</TH>
                  <TH>{t("customers.last")}</TH>
                </TR>
              </THead>
              <TBody>
                {rows.map((c) => {
                  const outstanding = Number(c.amount_due) - Number(c.amount_paid);
                  return (
                    <TR key={c.id}>
                      <TD>
                        <Link href={`/customers/${c.id}`} className="font-medium hover:underline">{c.full_name}</Link>
                        {c.email ? <span className="block text-xs text-muted-foreground">{c.email}</span> : null}
                      </TD>
                      <TD className="whitespace-nowrap">{formatPhone(c.phone_e164)}</TD>
                      <TD className="text-right tabular-nums">{formatNumber(c.registrations)}</TD>
                      <TD className="text-right tabular-nums">{formatNumber(c.tickets)}</TD>
                      <TD className="text-right tabular-nums">{formatMoney(c.amount_paid)}</TD>
                      <TD className={`text-right tabular-nums ${outstanding > 0 ? "text-orange-600" : ""}`}>{formatMoney(outstanding)}</TD>
                      <TD className="whitespace-nowrap text-muted-foreground">{formatDate(c.last_registration_at, locale)}</TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {pages > 1 ? (
        <div className="flex items-center justify-end gap-2">
          <Button asChild variant="outline" size="sm" className={page <= 0 ? "pointer-events-none opacity-50" : ""}>
            <Link href={pageHref(page - 1)} aria-disabled={page <= 0}><ChevronLeft /> {t("numbers.prev")}</Link>
          </Button>
          <span className="text-sm tabular-nums text-muted-foreground">{t("numbers.pageOf", { page: page + 1, pages })}</span>
          <Button asChild variant="outline" size="sm" className={page >= pages - 1 ? "pointer-events-none opacity-50" : ""}>
            <Link href={pageHref(page + 1)} aria-disabled={page >= pages - 1}>{t("numbers.next")} <ChevronRight /></Link>
          </Button>
        </div>
      ) : null}
    </div>
  );
}
