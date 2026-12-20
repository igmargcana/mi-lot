"use client";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Ban, CheckCircle2, Loader2, Lock, Pause, Play, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Modal } from "@/components/ui/dialog";
import { Field } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { changeCampaignStatus, deleteCampaign } from "../actions";

const ICONS = { active: Play, paused: Pause, closed: Lock, completed: CheckCircle2, cancelled: Ban } as const;

export function StatusControls({
  campaignId,
  status,
  next,
  permitConfirmed,
  canDelete,
}: {
  campaignId: string;
  status: string;
  next: string[];
  permitConfirmed: boolean;
  canDelete: boolean;
}) {
  const t = useTranslations();
  const [pending, start] = useTransition();
  const [permitOpen, setPermitOpen] = useState(false);
  const [permit, setPermit] = useState("");
  const [confirmed, setConfirmed] = useState(false);

  function run(target: string, permitRef?: string) {
    start(async () => {
      const res = await changeCampaignStatus(campaignId, target, permitRef);
      if (res?.ok) {
        toast.success(res.message);
        setPermitOpen(false);
      } else toast.error(res?.message ?? t("errors.generic"));
    });
  }

  return (
    <div className="flex flex-wrap gap-2">
      {next.map((target) => {
        const Icon = ICONS[target as keyof typeof ICONS] ?? Play;
        const label = t(`campaigns.actions.${target}${target === "active" && status !== "draft" ? "Again" : ""}`);
        if (target === "active" && !permitConfirmed) {
          return (
            <Button key={target} variant="gold" disabled={pending} onClick={() => setPermitOpen(true)}>
              <Icon /> {label}
            </Button>
          );
        }
        if (target === "cancelled" || target === "completed" || target === "closed") {
          return (
            <ConfirmDialog
              key={target}
              trigger={
                <Button variant={target === "cancelled" ? "outline" : "secondary"} disabled={pending}>
                  <Icon /> {label}
                </Button>
              }
              title={label}
              description={t(`campaigns.confirm.${target}`)}
              confirmLabel={label}
              cancelLabel={t("common.cancel")}
              destructive={target === "cancelled"}
              onConfirm={() => run(target)}
            />
          );
        }
        return (
          <Button key={target} variant={target === "active" ? "gold" : "outline"} disabled={pending} onClick={() => run(target)}>
            {pending ? <Loader2 className="animate-spin" /> : <Icon />} {label}
          </Button>
        );
      })}

      {canDelete ? (
        <ConfirmDialog
          trigger={
            <Button variant="ghost" className="text-destructive" disabled={pending}>
              <Trash2 /> {t("common.delete")}
            </Button>
          }
          title={t("campaigns.deleteTitle")}
          description={t("campaigns.deleteConfirm")}
          confirmLabel={t("common.delete")}
          cancelLabel={t("common.cancel")}
          destructive
          onConfirm={() =>
            start(async () => {
              const res = await deleteCampaign(campaignId);
              if (res && !res.ok) toast.error(res.message);
            })
          }
        />
      ) : null}

      <Modal open={permitOpen} onOpenChange={setPermitOpen} title={t("campaigns.permit.title")} description={t("campaigns.permit.description")} closeLabel={t("common.close")}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            run("active", permit);
          }}
        >
          <Field label={t("campaigns.permit.reference")} htmlFor="permit">
            <Input id="permit" value={permit} onChange={(e) => setPermit(e.target.value)} required maxLength={120} autoFocus />
          </Field>
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} required className="mt-0.5 size-4 accent-[var(--gold)]" />
            {t("campaigns.permit.confirm")}
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setPermitOpen(false)}>{t("common.cancel")}</Button>
            <Button type="submit" variant="gold" disabled={pending || !confirmed || !permit.trim()}>
              {pending ? <Loader2 className="animate-spin" /> : <Play />} {t("campaigns.actions.active")}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
