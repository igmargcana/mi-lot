import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { CheckCircle2, Info, MessageCircle } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatDateTime, formatMoney } from "@/lib/format";
import { formatPhone, whatsappLink } from "@/lib/phone";
import { localized, sha256Hex } from "@/lib/public";
import { campaignText } from "@/lib/campaign-text";
import { siteUrl } from "@/lib/site-url";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { ProofUpload, ShareCampaign } from "./client";

export const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" as const };

const TICKET_CLASSES: Record<string, string> = {
  reserved: "bg-yellow-300 text-yellow-950",
  registered: "bg-orange-500 text-white",
  paid: "bg-emerald-600 text-white",
};
const paymentVariant = (s: string) =>
  s === "paid" ? "success" : s === "partially_paid" || s === "pending" ? "warning" : s === "refunded" ? "danger" : "secondary";

export default async function DonePage({ params, searchParams }: PageProps<"/r/[slug]/done/[reference]">) {
  const { slug, reference } = await params;
  const k = (await searchParams).k;
  const token = typeof k === "string" ? k : "";
  const t = await getTranslations();
  const locale = await getLocale();
  const admin = createAdminClient();
  if (!admin) {
    return (
      <Card className="mt-10">
        <CardContent className="flex items-start gap-3 p-6 text-sm">
          <Info className="mt-0.5 size-5 shrink-0 text-gold" aria-hidden />
          {t("public.notConfigured")}
        </CardContent>
      </Card>
    );
  }
  if (!token || token.length > 100 || !/^[A-Z0-9-]{4,40}$/i.test(reference)) notFound();

  const { data: r } = await admin
    .from("registrations")
    .select(
      `id, reference_code, amount_due, amount_paid, payment_status, created_at, submitted_by,
       method:payment_methods(name, instructions),
       campaign:campaigns(slug, name, prize_name, translations, payment_instructions, allow_proof_upload, whatsapp_number, contact_phone,
         organization:organizations(name, whatsapp_number, contact_phone)),
       customer:customers(full_name),
       tickets(number, number_label, status),
       payments(review_state, status),
       reservation:reservations(expires_at, state)`,
    )
    .eq("reference_code", reference)
    .eq("access_token_hash", sha256Hex(token))
    .maybeSingle();
  if (!r || !r.campaign || r.campaign.slug !== slug) notFound();

  const c = r.campaign;
  const closed = r.payment_status === "cancelled" || r.payment_status === "refunded";
  const outstanding = Math.max(0, Number(r.amount_due) - Number(r.amount_paid));
  const tickets = r.tickets.filter((tk) => tk.status in TICKET_CLASSES).sort((a, b) => a.number - b.number);
  const pendingProofs = r.payments.filter((p) => p.status === "recorded" && p.review_state === "pending_review").length;
  const res = r.reservation && ["active", "extended"].includes(r.reservation.state) ? r.reservation : null;
  const instructions = [localized(r.method?.instructions, locale), localized(c.payment_instructions, locale)].filter(Boolean);
  const contact = c.whatsapp_number ?? c.organization?.whatsapp_number ?? c.contact_phone ?? c.organization?.contact_phone ?? null;
  const campaignUrl = `${await siteUrl()}/r/${c.slug}`;
  const submittedBy = (r.submitted_by ?? null) as { name?: string } | null;
  const contactText = t("public.contactText", { reference: r.reference_code, numbers: tickets.map((x) => x.number_label).join(", ") });

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border bg-card p-5 text-center shadow-sm">
        <CheckCircle2 className="mx-auto size-12 text-emerald-600" aria-hidden />
        <h1 className="mt-2 text-2xl font-bold">{closed ? t("public.doneClosed") : t("public.doneTitle")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {c.name} · {campaignText(c, "prize_name", locale)}
        </p>
        <p className="mt-4 text-xs uppercase tracking-widest text-muted-foreground">{t("public.reference")}</p>
        <p className="font-mono text-2xl font-semibold">{r.reference_code}</p>
        <div className="mt-2"><Badge variant={paymentVariant(r.payment_status)}>{t(`paymentStatus.${r.payment_status}`)}</Badge></div>
      </section>

      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-lg">{t("public.yourNumbers")}</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm">
            {r.customer?.full_name}
            {submittedBy?.name ? <span className="text-muted-foreground"> · {t("public.registeredBy", { name: submittedBy.name })}</span> : null}
          </p>
          <div className="flex flex-wrap gap-2">
            {tickets.map((tk) => (
              <span key={tk.number} className={cn("rounded-md px-3 py-1.5 font-mono text-lg font-semibold", TICKET_CLASSES[tk.status])}>
                {tk.number_label}
              </span>
            ))}
          </div>
          <dl className="grid grid-cols-3 gap-3 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">{t("registrations.amountDue")}</dt>
              <dd className="font-semibold tabular-nums">{formatMoney(r.amount_due)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t("registrations.amountPaid")}</dt>
              <dd className="font-semibold tabular-nums text-emerald-600">{formatMoney(r.amount_paid)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t("registrations.outstanding")}</dt>
              <dd className={cn("font-semibold tabular-nums", outstanding > 0 && !closed && "text-orange-600")}>{formatMoney(closed ? 0 : outstanding)}</dd>
            </div>
          </dl>
          {res && !closed ? (
            <p className="rounded-md bg-yellow-300/30 px-3 py-2 text-sm">{t("public.reservedUntil", { date: formatDateTime(res.expires_at, locale) })}</p>
          ) : null}
          {pendingProofs > 0 ? <p className="rounded-md bg-muted px-3 py-2 text-sm">{t("public.proofPending")}</p> : null}
        </CardContent>
      </Card>

      {!closed && outstanding > 0 && instructions.length ? (
        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-lg">{t("campaigns.fields.paymentInstructions")}</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            {r.method ? <p className="font-medium">{localized(r.method.name, locale)}</p> : null}
            {instructions.map((text, i) => <p key={i} className="whitespace-pre-line">{text}</p>)}
            <p className="text-muted-foreground">{t("public.mentionReference", { reference: r.reference_code })}</p>
          </CardContent>
        </Card>
      ) : null}

      {!closed && outstanding > 0 && c.allow_proof_upload ? (
        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-lg">{t("public.proofTitle")}</CardTitle></CardHeader>
          <CardContent>
            <ProofUpload reference={r.reference_code} token={token} outstanding={outstanding} disabled={pendingProofs >= 3} />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="space-y-3 p-5">
          {contact ? (
            <a
              href={whatsappLink(contact, contactText)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 rounded-md bg-[#25D366] px-4 py-2.5 font-medium text-white hover:opacity-90"
            >
              <MessageCircle className="size-4" aria-hidden /> {t("public.contactOrganizer", { phone: formatPhone(contact) })}
            </a>
          ) : null}
          <ShareCampaign url={campaignUrl} title={c.name} />
          <p className="text-center text-xs text-muted-foreground">{t("public.saveHint")}</p>
          <p className="text-center text-sm">
            <Link href={`/r/${c.slug}`} className="text-muted-foreground underline-offset-4 hover:underline">{t("public.registerMore")}</Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
