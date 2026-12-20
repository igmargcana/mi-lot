"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Dialog } from "radix-ui";
import { Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { MemberRole } from "@/lib/session";
import { Logo } from "./logo";
import { MOBILE_PRIMARY, NAV_ITEMS } from "./nav-items";
import { NavList } from "./sidebar";

export function MobileNav({ role }: { role: MemberRole }) {
  const t = useTranslations();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const primary = NAV_ITEMS.filter((i) => MOBILE_PRIMARY.includes(i.key) && (!i.roles || i.roles.includes(role)));

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      <ul className="grid grid-cols-5">
        {primary.map((item) => {
          const Icon = item.icon;
          const active = pathname.startsWith(item.href);
          const label = t(`nav.${item.key}`);
          return (
            <li key={item.key}>
              {item.phase ? (
                <span className="flex flex-col items-center gap-1 py-2 text-[11px] text-muted-foreground/50" aria-disabled="true">
                  <Icon className="size-5" aria-hidden />
                  <span className="max-w-full truncate px-1">{label}</span>
                </span>
              ) : (
                <Link
                  href={item.href}
                  className={cn("flex flex-col items-center gap-1 py-2 text-[11px]", active ? "text-gold" : "text-muted-foreground")}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon className="size-5" aria-hidden />
                  <span className="max-w-full truncate px-1">{label}</span>
                </Link>
              )}
            </li>
          );
        })}
        <li>
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Trigger className="flex w-full flex-col items-center gap-1 py-2 text-[11px] text-muted-foreground">
              <Menu className="size-5" aria-hidden />
              {t("nav.more")}
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
              <Dialog.Content className="fixed inset-y-0 left-0 z-50 w-72 overflow-y-auto bg-sidebar p-4 text-sidebar-foreground">
                <div className="mb-4 flex items-center justify-between">
                  <Dialog.Title asChild>
                    <span>
                      <Logo />
                    </span>
                  </Dialog.Title>
                  <Dialog.Close aria-label={t("common.close")} className="rounded p-1 hover:bg-white/10">
                    <X className="size-5" />
                  </Dialog.Close>
                </div>
                <Dialog.Description className="sr-only">{t("nav.menu")}</Dialog.Description>
                <NavList role={role} onNavigate={() => setOpen(false)} />
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </li>
      </ul>
    </nav>
  );
}
