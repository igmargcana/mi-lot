import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { CalendarClock, Plus, Ticket } from "lucide-react";
import { requireStaff } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { campaignStatusVariant } from "@/lib/campaigns";
import { formatDateTime, formatMoney, formatNumber, formatTicketNumber } from "@/lib/format";
import { publicAssetUrl } from "@/lib/storage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

const FILTERS = ["all", "draft", "active", "paused", "sold_out", "closed", "completed", "cancelled"] as const;

export async function generateMetadata() {
  const t = await getTranslations("nav");
  return { title: t("campaigns") };
}

export default async function CampaignsPage({ searchParams }: PageProps<"/campaigns">) {
  const session = await requireStaff();
  const t = await getTranslations();
  const locale = await getLocale();
  const sp = await searchParams;
  const filter = FILTERS.find((f) => f === sp.status) ?? "all";
  const supabase = await createClient();

  let query = supabase
    .from("campaigns")
    .select("id, name, slug, status, prize_name, prize_image_path, ticket_price, digits, range_start, range_end, draw_at")
    .eq("organization_id", session.org.id)
    .order("created_at", { ascending: false });
  if (filter !== "all") query = query.eq("status", filter);
  const { data: campaigns } = await query;

  const stats = await Promise.all(
    (campaigns ?? []).map((c) => supabase.rpc("campaign_stats", { p_campaign: c.id }).then((r) => r.data as { sales_pct?: number; available?: number } | null)),
  );

  const isAdmin = session.role === "admin";
  const createButton = isAdmin ? (
    <Button asChild variant="gold">
      <Link href="/campaigns/new"><Plus /> {t("dashboard.createCampaign")}</Link>
    </Button>
  ) : null;

  return (
    <div className="space-y-6">
      <PageHeader title={t("nav.campaigns")} description={t("campaigns.subtitle")} actions={createButton} />
      {sp.deleted === "1" ? <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{t("campaigns.deleted")}</p> : null}

      <nav aria-label={t("campaigns.filter")} className="flex gap-1 overflow-x-auto pb-1">
        {FILTERS.map((f) => (
          <Link
            key={f}
            href={f === "all" ? "/campaigns" : `/campaigns?status=${f}`}
            aria-current={filter === f ? "page" : undefined}
            className={cn(
              "shrink-0 rounded-full border px-3 py-1 text-sm",
              filter === f ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent",
            )}
          >
            {f === "all" ? t("campaigns.all") : t(`campaignStatus.${f}`)}
          </Link>
        ))}
      </nav>

      {!campaigns?.length ? (
        <EmptyState
          icon={Ticket}
          title={filter === "all" ? t("dashboard.noCampaigns") : t("campaigns.noneWithStatus")}
          description={filter === "all" ? t("dashboard.noCampaignsHint") : undefined}
          action={filter === "all" ? createButton : undefined}
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {campaigns.map((c, i) => {
            const img = publicAssetUrl(c.prize_image_path);
            const pct = Number(stats[i]?.sales_pct ?? 0);
            return (
              <li key={c.id}>
                <Link href={`/campaigns/${c.id}`} className="block h-full rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <Card className="h-full overflow-hidden transition-shadow hover:shadow-md">
                    <div className="relative aspect-[16/7] bg-gradient-to-br from-navy to-sidebar">
                      {img ? (
                        // eslint-disable-next-line @next/next/no-img-element -- user-uploaded image
                        <img src={img} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <Ticket className="absolute left-1/2 top-1/2 size-10 -translate-x-1/2 -translate-y-1/2 text-gold/60" aria-hidden />
                      )}
                      <Badge variant={campaignStatusVariant(c.status)} className="absolute right-3 top-3 bg-background/90">
                        {t(`campaignStatus.${c.status}`)}
                      </Badge>
                    </div>
                    <CardContent className="space-y-3 p-4">
                      <div>
                        <p className="truncate font-semibold">{c.name}</p>
                        <p className="truncate text-sm text-muted-foreground">{c.prize_name}</p>
                      </div>
                      <dl className="grid grid-cols-2 gap-2 text-sm">
                        <div>
                          <dt className="text-xs text-muted-foreground">{t("campaigns.fields.price")}</dt>
                          <dd className="tabular-nums">{formatMoney(c.ticket_price)}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">{t("campaigns.numbersRange")}</dt>
                          <dd className="font-mono">
                            {formatTicketNumber(c.range_start, c.digits)}–{formatTicketNumber(c.range_end, c.digits)}
                          </dd>
                        </div>
                      </dl>
                      <div className="space-y-1">
                        <Progress value={pct} label={t("dashboard.progress")} className="h-2" />
                        <p className="flex justify-between text-xs text-muted-foreground">
                          <span>{t("campaigns.soldPct", { pct })}</span>
                          <span>{t("campaigns.availableCount", { count: formatNumber(stats[i]?.available ?? 0) })}</span>
                        </p>
                      </div>
                      {c.draw_at ? (
                        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <CalendarClock className="size-3.5" aria-hidden /> {formatDateTime(c.draw_at, locale)}
                        </p>
                      ) : null}
                    </CardContent>
                  </Card>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
