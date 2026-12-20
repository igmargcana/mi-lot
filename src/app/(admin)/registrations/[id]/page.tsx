import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { requireStaff } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime, formatMoney } from "@/lib/format";
import { formatPhone } from "@/lib/phone";
import { buildRegistrationMessage } from "@/lib/wa-message";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { PaymentForm, ProofReview, RegistrationActions, WhatsAppButtons } from "./client";

const TICKET_CLASSES: Record<string, string> = {
  reserved: "bg-yellow-300 text-yellow-950",
  registered: "bg-orange-500 text-white",
  paid: "bg-emerald-600 text-white",
  cancelled: "bg-muted text-muted-foreground line-through",
  expired: "bg-muted text-muted-foreground line-through",
  released: "bg-muted text-muted-foreground line-through",
};
const paymentVariant = (s: string) =>
  s === "paid" ? "success" : s === "partially_paid" || s === "pending" ? "warning" : s === "refunded" ? "danger" : "secondary";

export async function generateMetadata({ params }: PageProps<"/registrations/[id]">) {
  const t = await getTranslations("registrations");
  return { title: `${t("title")} ${(await params).id.slice(0, 8)}` };
}

export default async function RegistrationPage({ params }: PageProps<"/registrations/[id]">) {
  const session = await requireStaff();
  const { id } = await params;
  const t = await getTranslations();
  const locale = await getLocale();
  const supabase = await createClient();

  const { data: r } = await supabase
    .from("registrations")
    .select(
      `id, reference_code, source, amount_due, amount_paid, payment_status, notes, created_at, locale, payment_method_id, submitted_by,
       campaign:campaigns(id, name, status, range_start),
       customer:customers(id, full_name, phone_e164, email, locale),
       creator:profiles!registrations_created_by_fkey(full_name, email),
       tickets(id, number, number_label, status, status_changed_at),
       payments(id, amount, paid_at, reference, notes, status, review_state, proof_path, method:payment_methods(name)),
       reservation:reservations(expires_at, state, history)`,
    )
    .eq("id", id)
    .eq("organization_id", session.org.id)
    .maybeSingle();
  if (!r || !r.campaign || !r.customer) notFound();

  const canSell = session.role === "admin" || session.role === "sales_agent";
  const closed = r.payment_status === "cancelled" || r.payment_status === "refunded";
  const outstanding = Math.max(0, Number(r.amount_due) - Number(r.amount_paid));
  const res = r.reservation;
  const canExtend = canSell && !closed && Number(r.amount_paid) === 0 && !!res && ["active", "extended", "expired"].includes(res.state);
  const canCancel = canSell && !closed && Number(r.amount_paid) === 0;

  const [{ data: methods }, wa] = await Promise.all([
    supabase.from("payment_methods").select("id, name, kind").eq("organization_id", session.org.id).eq("active", true).order("sort_order"),
    closed ? Promise.resolve(null) : buildRegistrationMessage(supabase, r.id),
  ]);
  const methodName = (n: unknown) => {
    const o = (n ?? {}) as Record<string, string>;
    return o[locale] || o.pap || o.es || o.en || "—";
  };
  const tickets = [...r.tickets].sort((a, b) => a.number - b.number);
  const proofPaths = r.payments.map((p) => p.proof_path).filter((x): x is string => !!x);
  const { data: signed } = proofPaths.length
    ? await supabase.storage.from("payment-proofs").createSignedUrls(proofPaths, 600)
    : { data: [] as { path: string | null; signedUrl: string }[] };
  const proofUrl = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  const submittedBy = (r.submitted_by ?? null) as { name?: string; phone?: string } | null;
  const payments = [...r.payments].sort((a, b) => b.paid_at.localeCompare(a.paid_at));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start gap-4">
        <div className="mr-auto min-w-0">
          <Link href={`/customers/${r.customer.id}`} className="text-sm text-muted-foreground hover:underline">← {r.customer.full_name}</Link>
          <h1 className="mt-1 flex flex-wrap items-center gap-3 text-2xl font-semibold">
            <span className="font-mono">{r.reference_code}</span>
            <Badge variant={paymentVariant(r.payment_status)}>{t(`paymentStatus.${r.payment_status}`)}</Badge>
          </h1>
          <p className="text-sm text-muted-foreground">
            <Link href={`/campaigns/${r.campaign.id}`} className="hover:underline">{r.campaign.name}</Link>
            {" · "}{formatDateTime(r.created_at, locale)}
            {" · "}{t(`registrations.source.${r.source}`)}
            {r.creator ? ` · ${r.creator.full_name ?? r.creator.email}` : ""}
          </p>
        </div>
        <RegistrationActions registrationId={r.id} canCancel={canCancel} canExtend={canExtend} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle className="text-base">{t("dashboard.numbers")}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {tickets.map((tk) => (
                <Link
                  key={tk.id}
                  href={`/numbers?campaign=${r.campaign!.id}&page=${Math.floor((tk.number - r.campaign!.range_start) / 100)}&focus=${tk.number}`}
                  title={t(`registrations.ticketStatus.${tk.status}`)}
                  className={cn("rounded-md px-3 py-1.5 font-mono text-lg font-semibold", TICKET_CLASSES[tk.status] ?? "bg-muted")}
                >
                  {tk.number_label}
                </Link>
              ))}
            </div>
            <dl className="grid grid-cols-3 gap-3 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">{t("registrations.amountDue")}</dt>
                <dd className="text-lg font-semibold tabular-nums">{formatMoney(r.amount_due)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{t("registrations.amountPaid")}</dt>
                <dd className="text-lg font-semibold tabular-nums text-emerald-600">{formatMoney(r.amount_paid)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{t("registrations.outstanding")}</dt>
                <dd className={cn("text-lg font-semibold tabular-nums", outstanding > 0 && !closed && "text-orange-600")}>{formatMoney(closed ? 0 : outstanding)}</dd>
              </div>
            </dl>
            {res ? (
              <p className={cn("rounded-md px-3 py-2 text-sm", res.state === "expired" ? "bg-muted" : "bg-yellow-300/30")}>
                {t(`registrations.reservation.${res.state}`, { date: formatDateTime(res.expires_at, locale) })}
              </p>
            ) : null}
            {r.notes ? <p className="whitespace-pre-line text-sm text-muted-foreground">{r.notes}</p> : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">{t("dashboard.customer")}</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            <Link href={`/customers/${r.customer.id}`} className="font-medium hover:underline">{r.customer.full_name}</Link>
            <p>{formatPhone(r.customer.phone_e164)}</p>
            {r.customer.email ? <p className="text-muted-foreground">{r.customer.email}</p> : null}
            <p className="text-muted-foreground">{t("register.customerLanguage")}: {r.customer.locale.toUpperCase()}</p>
            {submittedBy?.name ? (
              <p className="border-t pt-2 text-muted-foreground">
                {t("registrations.submittedBy")}: <span className="text-foreground">{submittedBy.name}</span>
                {submittedBy.phone ? ` · ${formatPhone(submittedBy.phone)}` : ""}
              </p>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {wa && canSell ? (
        <Card>
          <CardHeader><CardTitle className="text-base">{t("register.sendTitle")}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-md bg-muted p-3 text-sm">{wa.text}</pre>
            <WhatsAppButtons url={wa.url} text={wa.text} />
            <p className="text-xs text-muted-foreground">{t("register.manualNote")}</p>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader><CardTitle className="text-base">{t("registrations.payments")}</CardTitle></CardHeader>
        <CardContent className="space-y-6">
          {payments.length ? (
            <Table>
              <THead>
                <TR>
                  <TH>{t("registrations.paidAt")}</TH>
                  <TH>{t("register.method")}</TH>
                  <TH>{t("register.paymentReference")}</TH>
                  <TH className="text-right">{t("registrations.amount")}</TH>
                  <TH>{t("dashboard.status")}</TH>
                </TR>
              </THead>
              <TBody>
                {payments.map((p) => (
                  <TR key={p.id} className={cn(p.status !== "recorded" && "text-muted-foreground line-through")}>
                    <TD>{formatDateTime(p.paid_at, locale)}</TD>
                    <TD>{p.method ? methodName(p.method.name) : "—"}</TD>
                    <TD className="font-mono text-xs">{p.reference ?? "—"}</TD>
                    <TD className="text-right tabular-nums">{formatMoney(p.amount)}</TD>
                    <TD>
                      <div className="flex flex-wrap items-center gap-2">
                        {p.status !== "recorded"
                          ? t(`registrations.paymentRecord.${p.status}`)
                          : p.review_state === "pending_review" || p.review_state === "rejected"
                            ? t(`registrations.review.${p.review_state}`)
                            : t("registrations.paymentRecord.recorded")}
                        {p.proof_path && proofUrl.get(p.proof_path) ? (
                          <a href={proofUrl.get(p.proof_path) ?? undefined} target="_blank" rel="noopener noreferrer" className="text-xs underline underline-offset-2">
                            {t("registrations.viewProof")}
                          </a>
                        ) : null}
                        {session.role === "admin" && p.status === "recorded" && p.review_state === "pending_review" ? (
                          <ProofReview paymentId={p.id} registrationId={r.id} />
                        ) : null}
                      </div>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          ) : (
            <p className="text-sm text-muted-foreground">{t("registrations.noPayments")}</p>
          )}
          {canSell && !closed && outstanding > 0 ? (
            <div className="border-t pt-4">
              <p className="mb-3 text-sm font-medium">{t("registrations.recordPayment")}</p>
              <PaymentForm
                registrationId={r.id}
                outstanding={outstanding}
                methods={(methods ?? []).map((m) => ({ id: m.id, name: methodName(m.name) }))}
                defaultMethod={r.payment_method_id}
              />
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
