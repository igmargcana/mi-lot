"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { NativeSelect } from "@/components/ui/input";

import { CAMPAIGN_COOKIE } from "@/lib/constants";

/** Campaign selector shared by staff screens. Remembers the choice for one year. */
export function CampaignPicker({
  campaigns,
  current,
  keepParams = [],
}: {
  campaigns: { id: string; name: string; status: string }[];
  current: string;
  keepParams?: string[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const t = useTranslations();
  return (
    <label className="flex min-w-0 items-center gap-2 text-sm">
      <span className="shrink-0 text-muted-foreground">{t("dashboard.campaign")}</span>
      <NativeSelect
        className="w-auto min-w-0 max-w-72"
        value={current}
        onChange={(e) => {
          const id = e.target.value;
          document.cookie = `${CAMPAIGN_COOKIE}=${id}; path=/; max-age=31536000; samesite=lax`;
          const params = new URLSearchParams();
          for (const k of keepParams) {
            const v = search.get(k);
            if (v) params.set(k, v);
          }
          params.set("campaign", id);
          router.push(`${pathname}?${params.toString()}`);
        }}
      >
        {campaigns.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name} · {t(`campaignStatus.${c.status}`)}
          </option>
        ))}
      </NativeSelect>
    </label>
  );
}
