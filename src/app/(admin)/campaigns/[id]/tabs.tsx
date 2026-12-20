import Link from "next/link";
import { getTranslations } from "next-intl/server";

const TABS = [
  { key: "overview", phase: null, href: "" },
  { key: "settings", phase: null, href: "/edit" },
  { key: "publicLink", phase: null, href: "/link" },
  { key: "template", phase: 4, href: "" },
  { key: "results", phase: 6, href: "" },
] as const;

/** Tab bar shared by the campaign pages. Tabs for later phases are shown but disabled. */
export async function CampaignTabs({ campaignId, active, isAdmin }: { campaignId: string; active: "overview" | "publicLink"; isAdmin: boolean }) {
  const t = await getTranslations();
  return (
    <nav aria-label={t("campaigns.tabsLabel")} className="flex gap-1 overflow-x-auto border-b">
      {TABS.map((tab) => {
        const label = t(`campaigns.tabs.${tab.key}`);
        if (tab.phase) {
          return (
            <span key={tab.key} aria-disabled="true" title={t("common.comingIn", { phase: tab.phase })} className="flex shrink-0 items-center gap-1.5 px-3 py-2 text-sm text-muted-foreground/60">
              {label}
              <span className="rounded bg-muted px-1 text-[10px] font-medium">F{tab.phase}</span>
            </span>
          );
        }
        if (tab.key === "settings" && !isAdmin) return null;
        if (tab.key === active) {
          return (
            <span key={tab.key} aria-current="page" className="shrink-0 border-b-2 border-gold px-3 py-2 text-sm font-medium">
              {label}
            </span>
          );
        }
        return (
          <Link key={tab.key} href={`/campaigns/${campaignId}${tab.href}`} className="shrink-0 px-3 py-2 text-sm text-muted-foreground hover:text-foreground">
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
