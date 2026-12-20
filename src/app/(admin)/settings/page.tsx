import { getLocale, getTranslations } from "next-intl/server";
import { requireStaff } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { AddPaymentMethodForm, AppSettingsForm, OrganizationForm, PaymentMethodToggle } from "./forms";

export async function generateMetadata() {
  const t = await getTranslations("settings");
  return { title: t("title") };
}

export default async function SettingsPage() {
  const session = await requireStaff(["admin"]);
  const t = await getTranslations();
  const locale = (await getLocale()) as "pap" | "nl" | "en";
  const supabase = await createClient();

  const [{ data: org }, { data: settings }, { data: methods }] = await Promise.all([
    supabase.from("organizations").select("*").eq("id", session.org.id).single(),
    supabase.from("application_settings").select("key, value").eq("organization_id", session.org.id),
    supabase.from("payment_methods").select("*").eq("organization_id", session.org.id).order("sort_order"),
  ]);
  const values = Object.fromEntries((settings ?? []).map((s) => [s.key, s.value]));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t("settings.title")}</h1>

      <Card>
        <CardHeader><CardTitle className="text-base">{t("settings.organization")}</CardTitle></CardHeader>
        <CardContent>{org ? <OrganizationForm org={org} /> : null}</CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">{t("settings.reservations")}</CardTitle></CardHeader>
        <CardContent><AppSettingsForm values={values} /></CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">{t("settings.paymentMethods")}</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <Table>
            <THead>
              <TR>
                <TH>{t("settings.methodName")}</TH>
                <TH>{t("settings.methodKind")}</TH>
                <TH>{t("users.status")}</TH>
                <TH />
              </TR>
            </THead>
            <TBody>
              {(methods ?? []).map((m) => {
                const name = m.name as Record<string, string>;
                return (
                  <TR key={m.id}>
                    <TD className="font-medium">{name[locale] ?? name.pap}</TD>
                    <TD>{t(`settings.kind.${m.kind}`)}</TD>
                    <TD><Badge variant={m.active ? "success" : "secondary"}>{m.active ? t("common.active") : t("common.inactive")}</Badge></TD>
                    <TD className="text-right"><PaymentMethodToggle id={m.id} active={m.active} /></TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
          <AddPaymentMethodForm />
        </CardContent>
      </Card>
    </div>
  );
}
