"use client";
import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { revokeInvitation, updateMember } from "./actions";

export function MemberActions({ id, role, active, self }: { id: string; role: string; active: boolean; self: boolean }) {
  const t = useTranslations();
  const [pending, start] = useTransition();
  const run = (r: string, a: boolean) =>
    start(async () => {
      const res = await updateMember(id, r, a);
      if (res?.ok) toast.success(res.message);
      else toast.error(res?.message);
    });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <NativeSelect
        aria-label={t("users.role")}
        className="h-9 w-auto"
        value={role}
        disabled={pending || self}
        onChange={(e) => run(e.target.value, active)}
      >
        <option value="admin">{t("roles.admin")}</option>
        <option value="sales_agent">{t("roles.sales_agent")}</option>
        <option value="viewer">{t("roles.viewer")}</option>
      </NativeSelect>
      {self ? null : active ? (
        <ConfirmDialog
          trigger={<Button variant="outline" size="sm" disabled={pending}>{t("users.deactivate")}</Button>}
          title={t("users.deactivate")}
          description={t("users.deactivateConfirm")}
          confirmLabel={t("users.deactivate")}
          cancelLabel={t("common.cancel")}
          destructive
          onConfirm={() => run(role, false)}
        />
      ) : (
        <Button variant="outline" size="sm" disabled={pending} onClick={() => run(role, true)}>
          {t("users.activate")}
        </Button>
      )}
    </div>
  );
}

export function RevokeInvitation({ id }: { id: string }) {
  const t = useTranslations();
  const [pending, start] = useTransition();
  return (
    <ConfirmDialog
      trigger={<Button variant="ghost" size="sm" disabled={pending}>{t("users.revoke")}</Button>}
      title={t("users.revoke")}
      description={t("users.revokeConfirm")}
      confirmLabel={t("users.revoke")}
      cancelLabel={t("common.cancel")}
      destructive
      onConfirm={() =>
        start(async () => {
          const res = await revokeInvitation(id);
          if (res?.ok) toast.success(res.message);
          else toast.error(res?.message);
        })
      }
    />
  );
}
