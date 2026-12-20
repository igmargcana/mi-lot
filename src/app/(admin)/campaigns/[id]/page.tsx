import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Grid3x3, Pencil, ShieldCheck, Ticket, UserPlus } from "lucide-react";
import { requireStaff } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { STATUS_TRANSITIONS, campaignStatusVariant } from "@/lib/campaigns";
import { formatDateTime, formatMoney, formatNumber, formatTicketNumber } from "@/lib/format";
import { formatPhone } from "@/lib/phone";
import { publicAssetUrl } from "@/lib/storage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { StatusControls } from "./status-controls";

type Stats = {
  total: number; available: number; reserved: number; registered: number; paid: number; unpaid: number; blocked: number;
  customers: number; potential_revenue: number; actual_revenue: number; outstanding: number; sales_pct: number;
};

export default async function CampaignPage({ params, searchParams }: PageProps<"/campaigns/[id]">) {
  const session = await requireStaff();
  const { id } = await params;
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = (await getLocale()) as "pap" | "nl" | "en";
  const supabase = await createClient();

  const [{ data: c }, { data: statsData }, { count: regCount }] = await Promise.all([
    supabase.from("campaigns").select("*").eq("id", id).eq("organization_id", session.org.id).maybeSingle(),
    supabase.rpc("campaign_stats", { p_campaign: id }),
    supabase.from("registrations").select("id", { count: "exact", head: true }).eq("campaign_id", id),
  ]);
  if (!c) notFound();
  const stats = (statsData ?? {}) as Stats;
  const isAdmin = session.role === "admin";
  const canSell = isAdmin || session.role === "sales_agent";
  const open = c.status === "active" || c.status === "paused";
  const img = publicAssetUrl(c.prize_image_path);
  const pick = (v: unknown) => {
    const o = (v ?? {}) as Record<string, string>;
    return o[locale] || o.pap || o.nl || o.en || null;
  };

  const tabs = [
    { key: "overview", phase: null },
    { key: "settings", phase: null },
    { key: "publicLink", phase: 3 },
    { key: "template", phase: 4 },
    { key: "results", phase: 6 },
  ];

  const info: [string, React.ReactNode][] = [
    [t("campaigns.fields.price"), formatMoney(c.ticket_price)],
    [t("campaigns.numbersRange"), <span key="r" className="font-mono">{formatTicketNumber(c.range_start, c.digits)}–{formatTicketNumber(c.range_end, c.digits)}</span>],
    [t("campaigns.fields.digits"), c.digits],
    [t("campaigns.fields.maxPerRegistration"), c.max_numbers_per_registration],
    [t("campaigns.fields.ticketMode"), t(`campaigns.ticketMode.${c.ticket_mode}`)],
    [t("campaigns.fields.reservation"), c.reservation_minutes ? t("campaigns.minutes", { minutes: c.reservation_minutes }) : t("campaigns.noReservation")],
    [t("campaigns.fields.opensAt"), formatDateTime(c.registration_opens_at, locale)],
    [t("campaigns.fields.closesAt"), formatDateTime(c.registration_closes_at, locale)],
    [t("campaigns.fields.drawAt"), formatDateTime(c.draw_at, locale)],
    [t("campaigns.fields.contactPhone"), formatPhone(c.contact_phone)],
    [t("campaigns.fields.whatsappNumber"), formatPhone(c.whatsapp_number)],
    [t("campaigns.fields.allowProof"), c.allow_proof_upload ? t("common.yes") : t("common.no")],
  ];

  return (
    <div className="space-y-6">
      {sp.created === "1" || sp.saved === "1" ? (
        <p role="status" className="rounded-md border border-emerald-600/30 bg-emerald-600/10 px-3 py-2 text-sm text-emerald-800 dark:text-emerald-200">
          {sp.created === "1" ? t("campaigns.created") : t("common.saved")}
        </p>
      ) : null}

      <div className="flex flex-wrap items-start gap-4">
        <div className="mr-auto min-w-0">
          <Link href="/campaigns" className="text-sm text-muted-foreground hover:underline">← {t("nav.campaigns")}</Link>
          <h1 className="mt-1 flex flex-wrap items-center gap-3 text-2xl font-semibold">
            {c.name}
            <Badge variant={campaignStatusVariant(c.status)}>{t(`campaignStatus.${c.status}`)}</Badge>
          </h1>
          <p className="text-sm text-muted-foreground">{c.prize_name}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href={`/numbers?campaign=${c.id}`}><Grid3x3 /> {t("nav.numbers")}</Link>
          </Button>
          {canSell && open ? (
            <Button asChild>
              <Link href={`/register?campaign=${c.id}`}><UserPlus /> {t("nav.register")}</Link>
            </Button>
          ) : null}
        </div>
      </div>

      <nav aria-label={t("campaigns.tabsLabel")} className="flex gap-1 overflow-x-auto border-b">
        {tabs.map((tab) => {
          const label = t(`campaigns.tabs.${tab.key}`);
          if (tab.phase) {
            return (
              <span key={tab.key} aria-disabled="true" title={t("common.comingIn", { phase: tab.phase })} className="flex shrink-0 items-center gap-1.5 px-3 py-2 text-sm text-muted-foreground/60">
                {label}
                <span className="rounded bg-muted px-1 text-[10px] font-medium">F{tab.phase}</span>
              </span>
            );
          }
          if (tab.key === "settings") {
            return isAdmin ? (
              <Link key={tab.key} href={`/campaigns/${c.id}/edit`} className="shrink-0 px-3 py-2 text-sm text-muted-foreground hover:text-foreground">
                {label}
              </Link>
            ) : null;
          }
          return (
            <span key={tab.key} aria-current="page" className="shrink-0 border-b-2 border-gold px-3 py-2 text-sm font-medium">
              {label}
            </span>
          );
        })}
      </nav>

      {isAdmin ? (
        <Card>
          <CardContent className="flex flex-wrap items-center gap-4 p-4">
            <div className="mr-auto text-sm">
              {c.permit_confirmed_at ? (
                <span className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck className="size-4" aria-hidden />
                  {t("campaigns.permit.confirmedOn", { reference: c.permit_reference ?? "", date: formatDateTime(c.permit_confirmed_at, locale) })}
                </span>
              ) : (
                <span className="text-muted-foreground">{t("campaigns.permit.notYet")}</span>
              )}
            </div>
            <StatusControls
              campaignId={c.id}
              status={c.status}
              next={STATUS_TRANSITIONS[c.status] ?? []}
              permitConfirmed={Boolean(c.permit_confirmed_at)}
              canDelete={c.status === "draft" && (regCount ?? 0) === 0}
            />
            <Button asChild variant="outline">
              <Link href={`/campaigns/${c.id}/edit`}><Pencil /> {t("common.edit")}</Link>
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle className="text-base">{t("dashboard.progress")}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <Progress value={Number(stats.sales_pct ?? 0)} label={t("dashboard.progress")} />
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              {(
                [
                  ["available", formatNumber(stats.available), "bg-slate-300 dark:bg-slate-600"],
                  ["reserved", formatNumber(stats.reserved), "bg-yellow-400"],
                  ["registered", formatNumber(Number(stats.unpaid ?? 0) - Number(stats.reserved ?? 0)), "bg-orange-500"],
                  ["paid", formatNumber(stats.paid), "bg-emerald-500"],
                  ["blocked", formatNumber(stats.blocked), "bg-red-500"],
                  ["customers", formatNumber(stats.customers), null],
                  ["actual", formatMoney(stats.actual_revenue), null],
                  ["outstanding", formatMoney(stats.outstanding), null],
                ] as const
              ).map(([k, v, dot]) => (
                <div key={k}>
                  <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    {dot ? <span className={`size-2 rounded-full ${dot}`} aria-hidden /> : null}
                    {["available", "reserved", "registered", "paid", "blocked"].includes(k) ? t(`numbers.legend.${k === "available" ? "free" : k}`) : t(`dashboard.kpi.${k}`)}
                  </dt>
                  <dd className="font-semibold tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <div className="relative aspect-video bg-gradient-to-br from-navy to-sidebar">
            {img ? (
              // eslint-disable-next-line @next/next/no-img-element -- user-uploaded image
              <img src={img} alt={c.prize_name} className="h-full w-full object-cover" />
            ) : (
              <Ticket className="absolute left-1/2 top-1/2 size-10 -translate-x-1/2 -translate-y-1/2 text-gold/60" aria-hidden />
            )}
          </div>
          <CardContent className="space-y-1 p-4">
            <p className="font-medium">{c.prize_name}</p>
            {c.prize_description ? <p className="whitespace-pre-line text-sm text-muted-foreground">{c.prize_description}</p> : null}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">{t("campaigns.details")}</CardTitle></CardHeader>
          <CardContent>
            <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              {info.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">{t("campaigns.texts")}</CardTitle></CardHeader>
          <CardContent className="space-y-4 text-sm">
            {(
              [
                ["description", c.description],
                ["paymentInstructions", pick(c.payment_instructions)],
                ["terms", pick(c.terms)],
                ["eligibility", pick(c.eligibility)],
                ["privacy", pick(c.privacy_notice)],
              ] as const
            ).map(([k, v]) => (
              <div key={k}>
                <p className="text-xs text-muted-foreground">{t(`campaigns.fields.${k}`)}</p>
                <p className="whitespace-pre-line">{v || <span className="text-muted-foreground">—</span>}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
