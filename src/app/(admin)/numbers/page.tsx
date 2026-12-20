import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Grid3x3, Plus } from "lucide-react";
import { requireStaff } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { listCampaignOptions, resolveCampaign } from "@/lib/campaigns";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { CampaignPicker } from "@/components/campaign/campaign-picker";
import { NumberGrid, type GridTicket } from "./number-grid";

const PAGE_SIZE = 100;
const FILTERS = ["reserved", "registered", "paid", "blocked"] as const;
type Filter = (typeof FILTERS)[number];

export async function generateMetadata() {
  const t = await getTranslations("nav");
  return { title: t("numbers") };
}

export default async function NumbersPage({ searchParams }: PageProps<"/numbers">) {
  const session = await requireStaff();
  const t = await getTranslations();
  const sp = await searchParams;
  const supabase = await createClient();

  const campaigns = await listCampaignOptions(supabase, session.org.id);
  const campaign = await resolveCampaign(campaigns, sp.campaign);
  if (!campaign) {
    return (
      <div className="space-y-6">
        <PageHeader title={t("nav.numbers")} />
        <EmptyState
          icon={Grid3x3}
          title={t("dashboard.noCampaigns")}
          description={t("dashboard.noCampaignsHint")}
          action={
            session.role === "admin" ? (
              <Button asChild variant="gold"><Link href="/campaigns/new"><Plus /> {t("dashboard.createCampaign")}</Link></Button>
            ) : undefined
          }
        />
      </div>
    );
  }

  const filter: Filter | null = FILTERS.find((f) => f === sp.status) ?? null;
  const size = campaign.range_end - campaign.range_start + 1;
  const pageCount = Math.max(1, Math.ceil(size / PAGE_SIZE));
  const focus = typeof sp.focus === "string" && /^\d+$/.test(sp.focus) ? Number(sp.focus) : null;
  const requestedPage = Math.max(0, Math.trunc(Number(sp.page ?? 0)) || 0);

  const select =
    "id, number, number_label, status, block_reason, registration:registrations(id, reference_code, payment_status, amount_due, amount_paid, created_at, customer:customers(id, full_name, phone_e164), reservation:reservations(expires_at, state))";

  let tickets: GridTicket[] = [];
  let page = requestedPage;
  let filteredTotal = 0;
  let pageStart = campaign.range_start;
  let pageEnd = campaign.range_end;

  if (filter) {
    const { data, count } = await supabase
      .from("tickets")
      .select(select, { count: "exact" })
      .eq("campaign_id", campaign.id)
      .eq("status", filter)
      .order("number")
      .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
    tickets = (data ?? []) as unknown as GridTicket[];
    filteredTotal = count ?? 0;
  } else {
    page = Math.min(page, pageCount - 1);
    pageStart = campaign.range_start + page * PAGE_SIZE;
    pageEnd = Math.min(campaign.range_end, pageStart + PAGE_SIZE - 1);
    const { data } = await supabase
      .from("tickets")
      .select(select)
      .eq("campaign_id", campaign.id)
      .gte("number", pageStart)
      .lte("number", pageEnd)
      .in("status", ["reserved", "registered", "paid", "blocked"]);
    tickets = (data ?? []) as unknown as GridTicket[];
  }

  const { data: stats } = await supabase.rpc("campaign_stats", { p_campaign: campaign.id });
  const s = (stats ?? {}) as Record<string, number>;

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("nav.numbers")}
        actions={<CampaignPicker campaigns={campaigns} current={campaign.id} />}
      />
      <NumberGrid
        key={`${campaign.id}:${filter ?? "all"}`}
        campaign={campaign}
        tickets={tickets}
        filter={filter}
        page={page}
        pageCount={filter ? Math.max(1, Math.ceil(filteredTotal / PAGE_SIZE)) : pageCount}
        pageStart={pageStart}
        pageEnd={pageEnd}
        filteredTotal={filteredTotal}
        focus={focus}
        counts={{
          available: Number(s.available ?? 0),
          reserved: Number(s.reserved ?? 0),
          registered: Number(s.unpaid ?? 0) - Number(s.reserved ?? 0),
          paid: Number(s.paid ?? 0),
          blocked: Number(s.blocked ?? 0),
        }}
        canSell={session.role === "admin" || session.role === "sales_agent"}
        isAdmin={session.role === "admin"}
      />
    </div>
  );
}
