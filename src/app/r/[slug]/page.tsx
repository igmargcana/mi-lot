import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { CalendarClock, Info, Phone, Ticket } from "lucide-react";
import { formatDateTime, formatMoney, formatNumber, formatTicketNumber } from "@/lib/format";
import { formatPhone } from "@/lib/phone";
import { publicAssetUrl } from "@/lib/storage";
import { getPublicCampaign, getPublicNumbers, localized, registrationWindow } from "@/lib/public";
import { campaignText } from "@/lib/campaign-text";
import { Card, CardContent } from "@/components/ui/card";
import { PublicRegistration } from "./public-registration";

export async function generateMetadata({ params }: PageProps<"/r/[slug]">) {
  const { slug } = await params;
  const { campaign } = await getPublicCampaign(slug);
  if (!campaign) return { title: "MI LOT" };
  const img = publicAssetUrl(campaign.prize_image_path);
  const prize = campaignText(campaign, "prize_name", await getLocale()) ?? campaign.prize_name;
  return {
    title: campaign.name,
    description: `${prize} · ${formatMoney(campaign.ticket_price)}`,
    openGraph: { title: campaign.name, description: prize, images: img ? [img] : undefined },
  };
}

function Section({ title, text }: { title: string; text: string | null }) {
  if (!text) return null;
  return (
    <details className="group rounded-lg border bg-card px-4 py-3">
      <summary className="cursor-pointer list-none font-medium marker:hidden">
        <span className="flex items-center justify-between">
          {title}
          <span className="text-muted-foreground transition group-open:rotate-45">+</span>
        </span>
      </summary>
      <p className="mt-3 whitespace-pre-line text-sm text-muted-foreground">{text}</p>
    </details>
  );
}

export default async function PublicCampaignPage({ params }: PageProps<"/r/[slug]">) {
  const { slug } = await params;
  const t = await getTranslations();
  const locale = await getLocale();
  const { configured, campaign: c, methods, available } = await getPublicCampaign(slug);

  if (!configured) {
    return (
      <Card className="mt-10">
        <CardContent className="flex items-start gap-3 p-6 text-sm">
          <Info className="mt-0.5 size-5 shrink-0 text-gold" aria-hidden />
          {t("public.notConfigured")}
        </CardContent>
      </Card>
    );
  }
  if (!c) notFound();

  const img = publicAssetUrl(c.prize_image_path);
  const prizeName = campaignText(c, "prize_name", locale) ?? c.prize_name;
  const prizeDescription = campaignText(c, "prize_description", locale);
  const description = campaignText(c, "description", locale);
  const windowState = registrationWindow(c);
  const firstPage = await getPublicNumbers(c.id, c.range_start, Math.min(c.range_end, c.range_start + 99));
  const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? null;
  const contact = c.whatsapp_number ?? c.organization?.whatsapp_number ?? c.contact_phone ?? c.organization?.contact_phone ?? null;

  return (
    <div className="space-y-5">
      <section className="overflow-hidden rounded-2xl border bg-card shadow-sm">
        <div className="relative aspect-[16/9] bg-gradient-to-br from-navy to-sidebar">
          {img ? (
            // eslint-disable-next-line @next/next/no-img-element -- organizer-uploaded image
            <img src={img} alt={prizeName} className="h-full w-full object-cover" />
          ) : (
            <Ticket className="absolute left-1/2 top-1/2 size-16 -translate-x-1/2 -translate-y-1/2 text-gold/70" aria-hidden />
          )}
        </div>
        <div className="space-y-3 p-5">
          <p className="text-xs font-medium uppercase tracking-widest text-gold-foreground">{c.organization?.name}</p>
          <h1 className="text-2xl font-bold leading-tight">{c.name}</h1>
          <p className="text-lg">{prizeName}</p>
          {prizeDescription ? <p className="whitespace-pre-line text-sm text-muted-foreground">{prizeDescription}</p> : null}
          <dl className="grid grid-cols-2 gap-3 pt-2 text-sm sm:grid-cols-3">
            <div className="rounded-lg bg-muted p-3">
              <dt className="text-xs text-muted-foreground">{t("public.price")}</dt>
              <dd className="text-lg font-semibold">{formatMoney(c.ticket_price)}</dd>
            </div>
            <div className="rounded-lg bg-muted p-3">
              <dt className="text-xs text-muted-foreground">{t("public.available")}</dt>
              <dd className="text-lg font-semibold">{formatNumber(available)}</dd>
            </div>
            {c.draw_at ? (
              <div className="col-span-2 rounded-lg bg-muted p-3 sm:col-span-1">
                <dt className="flex items-center gap-1 text-xs text-muted-foreground"><CalendarClock className="size-3" aria-hidden /> {t("public.draw")}</dt>
                <dd className="font-semibold">{formatDateTime(c.draw_at, locale)}</dd>
              </div>
            ) : null}
          </dl>
          {c.registration_closes_at ? (
            <p className="text-sm text-muted-foreground">{t("public.closesOn", { date: formatDateTime(c.registration_closes_at, locale) })}</p>
          ) : null}
          {description ? <p className="whitespace-pre-line text-sm">{description}</p> : null}
        </div>
      </section>

      {windowState !== "open" ? (
        <p role="status" className="rounded-lg border border-gold/40 bg-gold/10 p-4 text-sm">
          {windowState === "not_yet"
            ? t("public.notYetOpen", { date: formatDateTime(c.registration_opens_at, locale) })
            : t(`public.window.${windowState}`)}
        </p>
      ) : null}

      <PublicRegistration
        campaign={{
          id: c.id,
          digits: c.digits,
          range_start: c.range_start,
          range_end: c.range_end,
          ticket_price: Number(c.ticket_price),
          max: c.max_numbers_per_registration,
          reservationMinutes: c.reservation_minutes,
        }}
        open={windowState === "open"}
        initialNumbers={firstPage}
        methods={methods.map((m) => ({
          id: m.id,
          name: localized(m.name, locale) ?? m.kind,
          instructions: localized(m.instructions, locale),
        }))}
        turnstileSiteKey={turnstileSiteKey}
        hasTerms={Boolean(localized(c.terms, locale))}
        hasPrivacy={Boolean(localized(c.privacy_notice, locale))}
        rangeLabel={`${formatTicketNumber(c.range_start, c.digits)}–${formatTicketNumber(c.range_end, c.digits)}`}
      />

      <div className="space-y-2">
        <Section title={t("campaigns.fields.paymentInstructions")} text={localized(c.payment_instructions, locale)} />
        <Section title={t("campaigns.fields.terms")} text={localized(c.terms, locale)} />
        <Section title={t("campaigns.fields.eligibility")} text={localized(c.eligibility, locale)} />
        <Section title={t("campaigns.fields.privacy")} text={localized(c.privacy_notice, locale)} />
      </div>

      {contact ? (
        <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Phone className="size-4" aria-hidden /> {t("public.questions")} {formatPhone(contact)}
        </p>
      ) : null}
    </div>
  );
}
