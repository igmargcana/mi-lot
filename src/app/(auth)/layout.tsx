import { Logo } from "@/components/shell/logo";
import { LocaleSwitcher } from "@/components/shell/locale-switcher";
import { ThemeToggle } from "@/components/shell/theme-toggle";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-gradient-to-br from-navy via-[#12305a] to-navy text-white">
      <header className="flex items-center justify-between p-4">
        <Logo className="text-lg" />
        <div className="flex items-center gap-1">
          <LocaleSwitcher />
          <ThemeToggle />
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-card p-6 text-card-foreground shadow-2xl sm:p-8">
          {children}
        </div>
      </main>
    </div>
  );
}
