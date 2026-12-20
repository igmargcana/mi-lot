import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import {
  AlertTriangle, Banknote, CheckCircle2, Clock, Hash, Hourglass, Percent, PiggyBank, Plus, Ticket, TrendingUp, UserPlus, Users, Wallet,
} from "lucide-react";
import { requireStaff } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime, formatMoney, formatNumber } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { CampaignPicker } from "@/components/campaign/campaign-picker";
import { resolveCampaign } from "@/lib/campaigns";
import { PaymentStatusChart, RegistrationsChart, RevenueChart } from "./charts";

type Stats = {
  total: number; available: number; reserved: number; registered: number; paid: number; unpaid: number; blocked: number;
  customers: number; potential_revenue: number; actual_revenue: number; outstanding: number; sales_pct: number; paid_pct: number;
};

const PAYMENT_STATUSES = ["pending", "partially_paid", "paid", "cancelled", "refunded"] as const;
const statusVariant = (s: string) =>
  s === "paid" ? "success" : s === "partially_paid" || s === "pending" ? "warning" : s === "refunded" ? "danger" : "secondary";

function isoHoursFromNow(hours: number) {
  return new Date(Date.now() + hours * 3600 * 1000).toISOString();
}

export async function generateMetadata() {
  const t = await getTranslations("dashboard");
  return { title: t("title") };
}

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const session = await requireStaff();
  const t = await getTranslations();
  const locale = await getLocale();
  const supabase = await createClient();
  const sp = await searchParams;

  const { data: campaigns } = await supabase
    .from("campaigns")
    .select("id, name, status, digits")
    .eq("organization_id", session.org.id)
    .order("created_at", { ascending: false });

  const current = await resolveCampaign(campaigns ?? [], sp.campaign);
  const canSell = session.role === "admin" || session.role === "sales_agent";
  const header = (
    <div className="flex flex-wrap items-center gap-3">
      <h1 className="mr-auto text-2xl font-semibold">{t("dashboard.title")}</h1>
      {campaigns && campaigns.length > 0 ? (
        <CampaignPicker campaigns={campaigns} current={current!.id} />
      ) : null}
      {canSell ? (
        <Button asChild variant="outline">
          <Link href="/register"><UserPlus /> {t("dashboard.quickRegistration")}</Link>
        </Button>
      ) : null}
      {session.role === "admin" ? (
        <Button asChild variant="gold">
          <Link href="/campaigns/new"><Plus /> {t("dashboard.createCampaign")}</Link>
        </Button>
      ) : null}
    </div>
  );

  const denied = sp.denied === "1" ? (
    <p role="alert" className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
      <AlertTriangle className="size-4" /> {t("errors.FORBIDDEN")}
    </p>
  ) : null;

  if (!campaigns || campaigns.length === 0) {
    return (
      <div className="space-y-6">
        {header}
        {denied}
        <EmptyState
          icon={Ticket}
          title={t("dashboard.noCampaigns")}
          description={t("dashboard.noCampaignsHint")}
          action={session.role === "admin" ? (
            <Button asChild variant="gold"><Link href="/campaigns/new"><Plus /> {t("dashboard.createCampaign")}</Link></Button>
          ) : undefined}
        />
      </div>
    );
  }

  const campaignId = current!.id;
  const in24h = isoHoursFromNow(24);

  const [statsRes, dailyRes, recentRegs, recentPays, expiring, ...statusCounts] = await Promise.all([
    supabase.rpc("campaign_stats", { p_campaign: campaignId }),
    supabase.rpc("campaign_daily", { p_campaign: campaignId, p_days: 30 }),
    supabase
      .from("registrations")
      .select("id, reference_code, created_at, amount_due, payment_status, customer:customers(full_name), tickets(number_label)")
      .eq("campaign_id", campaignId)
      .order("created_at", { ascending: false })
      .limit(8),
    supabase
      .from("payments")
      .select("id, amount, paid_at, review_state, registration:registrations!inner(reference_code, campaign_id, customer:customers(full_name))")
      .eq("registration.campaign_id", campaignId)
      .eq("status", "recorded")
      .order("paid_at", { ascending: false })
      .limit(8),
    supabase
      .from("reservations")
      .select("id, expires_at, registration:registrations!inner(reference_code, campaign_id, customer:customers(full_name), tickets(number_label))")
      .eq("registration.campaign_id", campaignId)
      .in("state", ["active", "extended"])
      .lte("expires_at", in24h)
      .order("expires_at")
      .limit(10),
    ...PAYMENT_STATUSES.map((s) =>
      supabase.from("registrations").select("id", { count: "exact", head: true }).eq("campaign_id", campaignId).eq("payment_status", s),
    ),
  ]);

  const stats = (statsRes.data ?? {}) as Stats;
  const daily = (dailyRes.data ?? []).map((d) => ({
    day: d.day,
    registrations: Number(d.registrations),
    tickets: Number(d.tickets),
    revenue: Number(d.revenue),
  }));
  const paymentData = PAYMENT_STATUSES.map((s, i) => ({ status: s, label: t(`paymentStatus.${s}`), count: statusCounts[i].count ?? 0 }));
  const sellable = Number(stats.total ?? 0) - Number(stats.blocked ?? 0);
  const taken = Number(stats.reserved ?? 0) + Number(stats.registered ?? 0);

  const kpis = [
    { key: "total", icon: Hash, value: formatNumber(stats.total) },
    { key: "available", icon: Ticket, value: formatNumber(stats.available) },
    { key: "reserved", icon: Hourglass, value: formatNumber(stats.reserved), tone: "text-amber-500" },
    { key: "registered", icon: CheckCircle2, value: formatNumber(stats.registered) },
    { key: "paid", icon: CheckCircle2, value: formatNumber(stats.paid), tone: "text-emerald-500" },
    { key: "unpaid", icon: Clock, value: formatNumber(stats.unpaid), tone: "text-orange-500" },
    { key: "customers", icon: Users, value: formatNumber(stats.customers) },
    { key: "potential", icon: TrendingUp, value: formatMoney(stats.potential_revenue) },
    { key: "actual", icon: Banknote, value: formatMoney(stats.actual_revenue), tone: "text-emerald-500" },
    { key: "outstanding", icon: Wallet, value: formatMoney(stats.outstanding), tone: "text-orange-500" },
    { key: "salesPct", icon: Percent, value: `${stats.sales_pct ?? 0}%` },
  ];

  return (
    <div className="space-y-6">
      {header}
      {denied}

      <section aria-label={t("dashboard.title")} className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {kpis.map(({ key, icon: Icon, value, tone }) => (
          <Card key={key}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                {t(`dashboard.kpi.${key}`)}
                <Icon className={`size-4 ${tone ?? ""}`} aria-hidden />
              </div>
              <p className="mt-2 truncate text-xl font-semibold tabular-nums">{value}</p>
            </CardContent>
          </Card>
        ))}
      </section>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">{t("dashboard.progress")}</CardTitle>
            <PiggyBank className="size-4 text-gold" aria-hidden />
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          <Progress value={Number(stats.sales_pct ?? 0)} label={t("dashboard.progress")} />
          <p className="text-sm text-muted-foreground">
            {t("dashboard.progressDetail", { taken: formatNumber(taken), sellable: formatNumber(sellable), paid: stats.paid_pct ?? 0 })}
          </p>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader><CardTitle className="text-base">{t("dashboard.dailyRegistrations")}</CardTitle></CardHeader>
          <CardContent><RegistrationsChart data={daily} label={t("dashboard.dailyRegistrations")} /></CardContent>
        </Card>
        <Card className="lg:col-span-1">
          <CardHeader><CardTitle className="text-base">{t("dashboard.revenue")}</CardTitle></CardHeader>
          <CardContent><RevenueChart data={daily} label={t("dashboard.revenue")} /></CardContent>
        </Card>
        <Card className="lg:col-span-1">
          <CardHeader><CardTitle className="text-base">{t("dashboard.paymentStatus")}</CardTitle></CardHeader>
          <CardContent><PaymentStatusChart data={paymentData} label={t("dashboard.paymentStatus")} /></CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader><CardTitle className="text-base">{t("dashboard.recentRegistrations")}</CardTitle></CardHeader>
          <CardContent>
            {recentRegs.data?.length ? (
              <Table>
                <THead>
                  <TR>
                    <TH>{t("dashboard.reference")}</TH>
                    <TH>{t("dashboard.customer")}</TH>
                    <TH>{t("dashboard.numbers")}</TH>
                    <TH className="text-right">{t("dashboard.amount")}</TH>
                    <TH>{t("dashboard.status")}</TH>
                  </TR>
                </THead>
                <TBody>
                  {recentRegs.data.map((r) => (
                    <TR key={r.id}>
                      <TD className="font-mono text-xs"><Link href={`/registrations/${r.id}`} className="hover:underline">{r.reference_code}</Link></TD>
                      <TD>{r.customer?.full_name}</TD>
                      <TD className="font-mono">{r.tickets.map((x) => x.number_label).join(", ")}</TD>
                      <TD className="text-right tabular-nums">{formatMoney(r.amount_due)}</TD>
                      <TD><Badge variant={statusVariant(r.payment_status)}>{t(`paymentStatus.${r.payment_status}`)}</Badge></TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            ) : (
              <p className="text-sm text-muted-foreground">{t("dashboard.nothingYet")}</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">{t("dashboard.expiring")}</CardTitle></CardHeader>
          <CardContent>
            {expiring.data?.length ? (
              <ul className="divide-y text-sm">
                {expiring.data.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{r.registration?.customer?.full_name}</span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {r.registration?.tickets.map((x) => x.number_label).join(", ")}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs text-amber-600 dark:text-amber-400">{formatDateTime(r.expires_at, locale)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">{t("dashboard.nothingYet")}</p>
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-3">
          <CardHeader><CardTitle className="text-base">{t("dashboard.recentPayments")}</CardTitle></CardHeader>
          <CardContent>
            {recentPays.data?.length ? (
              <Table>
                <THead>
                  <TR>
                    <TH>{t("dashboard.date")}</TH>
                    <TH>{t("dashboard.reference")}</TH>
                    <TH>{t("dashboard.customer")}</TH>
                    <TH className="text-right">{t("dashboard.amount")}</TH>
                  </TR>
                </THead>
                <TBody>
                  {recentPays.data.map((p) => (
                    <TR key={p.id}>
                      <TD>{formatDateTime(p.paid_at, locale)}</TD>
                      <TD className="font-mono text-xs">{p.registration?.reference_code}</TD>
                      <TD>{p.registration?.customer?.full_name}</TD>
                      <TD className="text-right tabular-nums">{formatMoney(p.amount)}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            ) : (
              <p className="text-sm text-muted-foreground">{t("dashboard.nothingYet")}</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
