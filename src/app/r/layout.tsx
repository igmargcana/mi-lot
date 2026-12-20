import { Logo } from "@/components/shell/logo";
import { LocaleSwitcher } from "@/components/shell/locale-switcher";
import { ThemeToggle } from "@/components/shell/theme-toggle";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between bg-navy px-4 text-white">
        <Logo />
        <div className="flex items-center gap-1">
          <LocaleSwitcher />
          <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-32 pt-4">{children}</main>
      <footer className="border-t px-4 py-6 text-center text-xs text-muted-foreground">MI LOT – Digital Raffle Manager</footer>
    </div>
  );
}
