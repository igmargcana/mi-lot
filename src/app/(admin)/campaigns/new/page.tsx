import { getTranslations } from "next-intl/server";
import { requireStaff } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { CampaignForm } from "../campaign-form";

export async function generateMetadata() {
  const t = await getTranslations("campaigns");
  return { title: t("newTitle") };
}

export default async function NewCampaignPage() {
  const session = await requireStaff(["admin"]);
  const t = await getTranslations();
  const supabase = await createClient();
  const { data } = await supabase
    .from("application_settings")
    .select("value")
    .eq("organization_id", session.org.id)
    .eq("key", "reservation_default_minutes")
    .maybeSingle();
  const minutes = Number(data?.value ?? 1440) || 1440;
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title={t("campaigns.newTitle")} description={t("campaigns.newSubtitle")} />
      <Card>
        <CardContent className="p-5 md:p-6">
          <CampaignForm orgId={session.org.id} campaign={null} numbersLocked={false} defaultReservationMinutes={minutes} />
        </CardContent>
      </Card>
    </div>
  );
}
