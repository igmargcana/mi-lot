import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { SetupForm } from "./setup-form";

export default async function SetupPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.org) redirect("/dashboard");

  const t = await getTranslations("setup");
  const tc = await getTranslations("common");
  const supabase = await createClient();
  const { data: open } = await supabase.rpc("setup_open");

  if (!open) {
    return (
      <>
        <h1 className="text-2xl font-semibold">{t("noAccessTitle")}</h1>
        <p className="mt-3 text-sm text-muted-foreground">{t("noAccess", { email: session.email })}</p>
        <form action="/auth/signout" method="post" className="mt-6">
          <button className="text-sm font-medium underline-offset-4 hover:underline">{tc("signOut")}</button>
        </form>
      </>
    );
  }

  return (
    <>
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <p className="mb-6 mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
      <SetupForm />
    </>
  );
}
