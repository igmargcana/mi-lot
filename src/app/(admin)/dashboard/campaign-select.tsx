"use client";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { NativeSelect } from "@/components/ui/input";

export function CampaignSelect({ campaigns, current }: { campaigns: { id: string; name: string; status: string }[]; current: string }) {
  const router = useRouter();
  const t = useTranslations();
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">{t("dashboard.campaign")}</span>
      <NativeSelect
        className="w-auto min-w-56"
        value={current}
        onChange={(e) => router.push(`/dashboard?campaign=${e.target.value}`)}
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
