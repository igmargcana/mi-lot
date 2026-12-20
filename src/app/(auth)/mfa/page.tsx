import { getTranslations } from "next-intl/server";
import { MfaForm } from "./mfa-form";

export default async function MfaPage({ searchParams }: PageProps<"/mfa">) {
  const t = await getTranslations("auth");
  const sp = await searchParams;
  return (
    <>
      <h1 className="text-2xl font-semibold">{t("mfaTitle")}</h1>
      <p className="mb-6 mt-1 text-sm text-muted-foreground">{t("mfaSubtitle")}</p>
      <MfaForm next={typeof sp.next === "string" ? sp.next : undefined} />
    </>
  );
}
