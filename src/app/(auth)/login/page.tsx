import { getTranslations } from "next-intl/server";
import { LoginForm } from "./login-form";

export async function generateMetadata() {
  const t = await getTranslations("auth");
  return { title: t("loginTitle") };
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const t = await getTranslations("auth");
  const sp = await searchParams;
  return (
    <>
      <h1 className="text-2xl font-semibold">{t("loginTitle")}</h1>
      <p className="mb-6 mt-1 text-sm text-muted-foreground">{t("loginSubtitle")}</p>
      <LoginForm next={typeof sp.next === "string" ? sp.next : undefined} linkError={sp.error === "link"} />
    </>
  );
}
