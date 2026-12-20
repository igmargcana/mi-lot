import Link from "next/link";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { LogOut, UserCircle } from "lucide-react";
import { requireStaff } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { Logo } from "@/components/shell/logo";
import { NavList } from "@/components/shell/sidebar";
import { MobileNav } from "@/components/shell/mobile-nav";
import { LocaleSwitcher } from "@/components/shell/locale-switcher";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { OrgSwitcher } from "@/components/shell/org-switcher";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requireStaff();
  const t = await getTranslations();
  const supabase = await createClient();

  // Two-step verification: finish the challenge if a factor exists; enforce it for admins when the org requires it.
  const [{ data: aal }, { data: mfaSetting }] = await Promise.all([
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    supabase
      .from("application_settings")
      .select("value")
      .eq("organization_id", session.org.id)
      .eq("key", "require_mfa_for_admins")
      .maybeSingle(),
  ]);
  if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") redirect("/mfa");
  const pathname = (await headers()).get("x-pathname") ?? "";
  if (mfaSetting?.value === true && session.role === "admin" && aal?.currentLevel !== "aal2" && !pathname.startsWith("/account")) {
    redirect("/account?mfa=required");
  }

  const orgs = session.isSuperAdmin
    ? (await supabase.from("organizations").select("id, name").order("name")).data ?? []
    : session.memberships.map((m) => ({ id: m.organization.id, name: m.organization.name }));
  const roleLabel = session.isSuperAdmin ? t("roles.super_admin") : t(`roles.${session.role}`);

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[16rem_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col bg-sidebar text-sidebar-foreground md:flex">
        <div className="p-5">
          <Link href="/dashboard" className="text-white">
            <Logo className="text-lg" />
          </Link>
        </div>
        <nav className="flex-1 overflow-y-auto px-3" aria-label={t("nav.menu")}>
          <NavList role={session.role} />
        </nav>
        <div className="border-t border-white/10 p-3 text-sm">
          <Link href="/account" className="flex items-center gap-2 rounded-md px-3 py-2 hover:bg-white/10">
            <UserCircle className="size-4" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block truncate">{session.profile.full_name ?? session.email}</span>
              <span className="block truncate text-xs text-sidebar-foreground/60">{roleLabel}</span>
            </span>
          </Link>
          <form action="/auth/signout" method="post">
            <button className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sidebar-foreground/80 hover:bg-white/10">
              <LogOut className="size-4" aria-hidden />
              {t("common.signOut")}
            </button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col pb-20 md:pb-0">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-background/90 px-4 backdrop-blur">
          <span className="md:hidden">
            <Logo />
          </span>
          <div className="hidden min-w-0 md:block">
            <OrgSwitcher orgs={orgs} current={session.org.id} />
          </div>
          <div className="ml-auto flex items-center gap-1">
            <LocaleSwitcher />
            <ThemeToggle />
            <Link href="/account" className="rounded-md p-2 hover:bg-accent md:hidden" aria-label={t("common.account")}>
              <UserCircle className="size-5" />
            </Link>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 md:p-6">{children}</main>
      </div>
      <MobileNav role={session.role} />
    </div>
  );
}
