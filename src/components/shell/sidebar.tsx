"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import type { MemberRole } from "@/lib/session";
import { NAV_ITEMS } from "./nav-items";

export function NavList({ role, onNavigate }: { role: MemberRole; onNavigate?: () => void }) {
  const t = useTranslations();
  const pathname = usePathname();
  return (
    <ul className="space-y-0.5">
      {NAV_ITEMS.filter((i) => !i.roles || i.roles.includes(role)).map((item) => {
        const Icon = item.icon;
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        if (item.phase) {
          return (
            <li key={item.key}>
              <span
                className="flex cursor-not-allowed items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground/40"
                aria-disabled="true"
                title={t("common.comingIn", { phase: item.phase })}
              >
                <Icon className="size-4" aria-hidden />
                <span className="flex-1">{t(`nav.${item.key}`)}</span>
                <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide">
                  F{item.phase}
                </span>
              </span>
            </li>
          );
        }
        return (
          <li key={item.key}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground/80 transition-colors hover:bg-white/10 hover:text-white",
                active && "bg-gold/15 font-medium text-gold hover:bg-gold/20 hover:text-gold",
              )}
            >
              <Icon className="size-4" aria-hidden />
              {t(`nav.${item.key}`)}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
