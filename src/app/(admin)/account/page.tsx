import { getTranslations } from "next-intl/server";
import { requireStaff } from "@/lib/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PasswordForm, ProfileForm } from "./forms";
import { MfaCard } from "./mfa-card";

export async function generateMetadata() {
  const t = await getTranslations("account");
  return { title: t("title") };
}

export default async function AccountPage({ searchParams }: PageProps<"/account">) {
  const session = await requireStaff();
  const t = await getTranslations();
  const sp = await searchParams;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t("account.title")}</h1>
      <Card>
        <CardHeader><CardTitle className="text-base">{t("account.profile")}</CardTitle></CardHeader>
        <CardContent><ProfileForm profile={session.profile} email={session.email} /></CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-base">{t("account.security")}</CardTitle></CardHeader>
        <CardContent className="space-y-8">
          <MfaCard required={sp.mfa === "required"} />
          <div className="space-y-3">
            <h4 className="font-medium">{t("account.changePassword")}</h4>
            <PasswordForm />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
