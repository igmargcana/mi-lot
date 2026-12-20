import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { requireStaff } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { CampaignForm, type CampaignFormValues } from "../../campaign-form";

export async function generateMetadata() {
  const t = await getTranslations("campaigns");
  return { title: t("editTitle") };
}

export default async function EditCampaignPage({ params }: PageProps<"/campaigns/[id]/edit">) {
  const session = await requireStaff(["admin"]);
  const { id } = await params;
  const t = await getTranslations();
  const supabase = await createClient();
  const [{ data: c }, { count }] = await Promise.all([
    supabase.from("campaigns").select("*").eq("id", id).eq("organization_id", session.org.id).maybeSingle(),
    supabase.from("tickets").select("id", { count: "exact", head: true }).eq("campaign_id", id),
  ]);
  if (!c) notFound();

  const values: CampaignFormValues = {
    ...c,
    ticket_price: Number(c.ticket_price),
    payment_instructions: (c.payment_instructions ?? {}) as CampaignFormValues["payment_instructions"],
    terms: (c.terms ?? {}) as CampaignFormValues["terms"],
    eligibility: (c.eligibility ?? {}) as CampaignFormValues["eligibility"],
    privacy_notice: (c.privacy_notice ?? {}) as CampaignFormValues["privacy_notice"],
    translations: (c.translations ?? {}) as CampaignFormValues["translations"],
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title={t("campaigns.editTitle")} description={c.name} />
      <Card>
        <CardContent className="p-5 md:p-6">
          <CampaignForm orgId={session.org.id} campaign={values} numbersLocked={(count ?? 0) > 0} defaultReservationMinutes={1440} />
        </CardContent>
      </Card>
    </div>
  );
}
