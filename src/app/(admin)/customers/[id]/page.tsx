import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { MessageCircle, UserPlus } from "lucide-react";
import { requireStaff } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime, formatMoney, formatNumber } from "@/lib/format";
import { formatPhone, whatsappLink } from "@/lib/phone";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { CustomerForm } from "./customer-form";

const paymentVariant = (s: string) =>
  s === "paid" ? "success" : s === "partially_paid" || s === "pending" ? "warning" : s === "refunded" ? "danger" : "secondary";

export async function generateMetadata() {
  const t = await getTranslations("nav");
  return { title: t("customers") };
}

export default async function CustomerPage({ params }: PageProps<"/customers/[id]">) {
  const session = await requireStaff();
  const { id } = await params;
  const t = await getTranslations();
  const locale = await getLocale();
  const supabase = await createClient();

  const [{ data: c }, { data: regs }] = await Promise.all([
    supabase.from("customers").select("*").eq("id", id).eq("organization_id", session.org.id).maybeSingle(),
    supabase
      .from("registrations")
      .select("id, reference_code, created_at, amount_due, amount_paid, payment_status, source, campaign:campaigns(id, name), tickets(number, number_label, status)")
      .eq("customer_id", id)
      .order("created_at", { ascending: false }),
  ]);
  if (!c) notFound();

  const active = (regs ?? []).filter((r) => r.payment_status !== "cancelled" && r.payment_status !== "refunded");
  const due = active.reduce((s, r) => s + Number(r.amount_due), 0);
  const paid = active.reduce((s, r) => s + Number(r.amount_paid), 0);
  const liveTickets = active.flatMap((r) => r.tickets.filter((x) => ["reserved", "registered", "paid"].includes(x.status)));
  const canEdit = session.role === "admin" || session.role === "sales_agent";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start gap-4">
        <div className="mr-auto min-w-0">
          <Link href="/customers" className="text-sm text-muted-foreground hover:underline">← {t("nav.customers")}</Link>
          <h1 className="mt-1 text-2xl font-semibold">{c.full_name}</h1>
          <p className="text-sm text-muted-foreground">
            {formatPhone(c.phone_e164)} · {t("customers.since", { date: formatDateTime(c.created_at, locale) })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" className="text-[#128C7E]">
            <a href={whatsappLink(c.phone_e164, "")} target="_blank" rel="noopener noreferrer"><MessageCircle /> WhatsApp</a>
          </Button>
          {canEdit ? (
            <Button asChild><Link href="/register"><UserPlus /> {t("nav.register")}</Link></Button>
          ) : null}
        </div>
      </div>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(
          [
            ["registrations", formatNumber(active.length)],
            ["tickets", formatNumber(liveTickets.length)],
            ["paid", formatMoney(paid)],
            ["outstanding", formatMoney(due - paid)],
          ] as const
        ).map(([k, v]) => (
          <Card key={k}>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">{t(`customers.totals.${k}`)}</p>
              <p className="mt-1 text-xl font-semibold tabular-nums">{v}</p>
            </CardContent>
          </Card>
        ))}
      </section>

      <div className="grid gap-4 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader><CardTitle className="text-base">{t("customers.history")}</CardTitle></CardHeader>
          <CardContent>
            {regs?.length ? (
              <Table>
                <THead>
                  <TR>
                    <TH>{t("dashboard.reference")}</TH>
                    <TH>{t("dashboard.campaign")}</TH>
                    <TH>{t("dashboard.numbers")}</TH>
                    <TH className="text-right">{t("dashboard.amount")}</TH>
                    <TH>{t("dashboard.status")}</TH>
                  </TR>
                </THead>
                <TBody>
                  {regs.map((r) => (
                    <TR key={r.id}>
                      <TD>
                        <Link href={`/registrations/${r.id}`} className="font-mono text-xs hover:underline">{r.reference_code}</Link>
                        <span className="block text-xs text-muted-foreground">{formatDateTime(r.created_at, locale)}</span>
                      </TD>
                      <TD>{r.campaign?.name}</TD>
                      <TD className="font-mono">
                        {[...r.tickets].sort((a, b) => a.number - b.number).map((x) => x.number_label).join(", ")}
                      </TD>
                      <TD className="text-right tabular-nums">
                        {formatMoney(r.amount_due)}
                        <span className="block text-xs text-muted-foreground">{formatMoney(r.amount_paid)}</span>
                      </TD>
                      <TD><Badge variant={paymentVariant(r.payment_status)}>{t(`paymentStatus.${r.payment_status}`)}</Badge></TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            ) : (
              <p className="text-sm text-muted-foreground">{t("dashboard.nothingYet")}</p>
            )}
          </CardContent>
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader><CardTitle className="text-base">{t("customers.profile")}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <CustomerForm customer={c} readOnly={!canEdit} />
            {c.whatsapp_consent_at ? (
              <p className="text-xs text-muted-foreground">{t("customers.consentOn", { date: formatDateTime(c.whatsapp_consent_at, locale) })}</p>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
