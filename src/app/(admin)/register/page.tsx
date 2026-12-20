import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Plus, UserPlus } from "lucide-react";
import { requireStaff } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { listCampaignOptions, resolveCampaign } from "@/lib/campaigns";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { CampaignPicker } from "@/components/campaign/campaign-picker";
import { RegisterForm } from "./register-form";

export async function generateMetadata() {
  const t = await getTranslations("nav");
  return { title: t("register") };
}

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const session = await requireStaff(["admin", "sales_agent"]);
  const t = await getTranslations();
  const locale = await getLocale();
  const sp = await searchParams;
  const supabase = await createClient();

  const all = await listCampaignOptions(supabase, session.org.id);
  const openCampaigns = all.filter((c) => c.status === "active" || c.status === "paused");
  const campaign = await resolveCampaign(openCampaigns, sp.campaign);

  if (!campaign) {
    return (
      <div className="space-y-6">
        <PageHeader title={t("nav.register")} />
        <EmptyState
          icon={UserPlus}
          title={t("register.noOpenCampaign")}
          description={t("register.noOpenCampaignHint")}
          action={
            session.role === "admin" ? (
              <Button asChild variant="gold"><Link href={all.length ? "/campaigns" : "/campaigns/new"}><Plus /> {all.length ? t("nav.campaigns") : t("dashboard.createCampaign")}</Link></Button>
            ) : undefined
          }
        />
      </div>
    );
  }

  const [{ data: methods }, { data: setting }] = await Promise.all([
    supabase
      .from("payment_methods")
      .select("id, name, kind")
      .eq("organization_id", session.org.id)
      .eq("active", true)
      .order("sort_order"),
    supabase
      .from("application_settings")
      .select("value")
      .eq("organization_id", session.org.id)
      .eq("key", "reservation_default_minutes")
      .maybeSingle(),
  ]);

  const initialNumbers =
    typeof sp.numbers === "string"
      ? [...new Set(sp.numbers.split(",").filter((s) => /^\d+$/.test(s)).map(Number))]
          .filter((n) => n >= campaign.range_start && n <= campaign.range_end)
          .slice(0, campaign.max_numbers_per_registration)
      : [];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title={t("nav.register")} actions={<CampaignPicker campaigns={openCampaigns} current={campaign.id} />} />
      <RegisterForm
        key={`${campaign.id}:${typeof sp.n === "string" ? sp.n : ""}`}
        campaign={{ ...campaign, ticket_price: Number(campaign.ticket_price) }}
        methods={(methods ?? []).map((m) => {
          const name = (m.name ?? {}) as Record<string, string>;
          return { id: m.id, name: name[locale] || name.pap || name.en || m.kind };
        })}
        initialNumbers={initialNumbers}
        initialReserve={sp.reserve === "1"}
        defaultReserveMinutes={campaign.reservation_minutes ?? (Number(setting?.value ?? 1440) || 1440)}
        uiLocale={locale}
      />
    </div>
  );
}
