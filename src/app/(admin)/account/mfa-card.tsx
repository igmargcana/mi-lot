"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

type Enrollment = { factorId: string; qr: string; secret: string };

export function MfaCard({ required }: { required: boolean }) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [verifiedFactor, setVerifiedFactor] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [code, setCode] = useState("");

  async function refresh() {
    const supabase = createClient();
    const { data } = await supabase.auth.mfa.listFactors();
    setVerifiedFactor(data?.totp.find((f) => f.status === "verified")?.id ?? null);
    setLoaded(true);
  }
  useEffect(() => {
    let alive = true;
    createClient()
      .auth.mfa.listFactors()
      .then(({ data }) => {
        if (!alive) return;
        setVerifiedFactor(data?.totp.find((f) => f.status === "verified")?.id ?? null);
        setLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const begin = () =>
    start(async () => {
      const supabase = createClient();
      // Remove unfinished enrollments first so a retry does not collide
      const { data: existing } = await supabase.auth.mfa.listFactors();
      for (const f of existing?.all ?? []) {
        if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
      }
      const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `MI LOT ${Date.now()}` });
      if (error || !data) return void toast.error(t("errors.generic"));
      setEnrollment({ factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    });

  const confirm = () =>
    start(async () => {
      if (!enrollment) return;
      const supabase = createClient();
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: enrollment.factorId, code: code.replace(/\s/g, "") });
      if (error) return void toast.error(t("auth.invalidCode"));
      setEnrollment(null);
      setCode("");
      toast.success(t("account.mfaEnabled"));
      await refresh();
      router.refresh();
    });

  const disable = () =>
    start(async () => {
      if (!verifiedFactor) return;
      const supabase = createClient();
      const { error } = await supabase.auth.mfa.unenroll({ factorId: verifiedFactor });
      if (error) return void toast.error(t("errors.generic"));
      toast.success(t("account.mfaDisabled"));
      await refresh();
      router.refresh();
    });

  return (
    <div className="space-y-4">
      {required && !verifiedFactor ? (
        <p role="alert" className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">{t("account.mfaRequired")}</p>
      ) : null}
      <div className="flex items-center gap-3">
        <ShieldCheck className="size-5 text-gold" aria-hidden />
        <span className="font-medium">{t("account.mfa")}</span>
        {loaded ? (
          <Badge variant={verifiedFactor ? "success" : "secondary"}>{verifiedFactor ? t("account.mfaOn") : t("account.mfaOff")}</Badge>
        ) : null}
      </div>

      {loaded && !verifiedFactor && !enrollment ? (
        <Button onClick={begin} disabled={pending}>{t("account.mfaEnable")}</Button>
      ) : null}

      {enrollment ? (
        <div className="grid gap-4 rounded-lg border p-4 sm:grid-cols-[auto_1fr]">
          {/* eslint-disable-next-line @next/next/no-img-element -- QR is an SVG data URL from Supabase */}
          <img src={enrollment.qr} alt="QR" className="size-44 rounded bg-white p-2" />
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">{t("account.mfaScan")}</p>
            <p className="text-xs text-muted-foreground">
              {t("account.mfaSecret")}: <code className="break-all font-mono">{enrollment.secret}</code>
            </p>
            <Field label={t("auth.code")} htmlFor="mfa-code">
              <Input id="mfa-code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} />
            </Field>
            <Button onClick={confirm} disabled={pending || code.replace(/\s/g, "").length !== 6}>{t("auth.verify")}</Button>
          </div>
        </div>
      ) : null}

      {verifiedFactor ? (
        <ConfirmDialog
          trigger={<Button variant="outline" disabled={pending}>{t("account.mfaDisable")}</Button>}
          title={t("account.mfaDisable")}
          description={t("account.mfaDisableConfirm")}
          confirmLabel={t("account.mfaDisable")}
          cancelLabel={t("common.cancel")}
          destructive
          onConfirm={disable}
        />
      ) : null}
    </div>
  );
}
