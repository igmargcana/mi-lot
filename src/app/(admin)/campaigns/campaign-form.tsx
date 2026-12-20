"use client";
import { useActionState, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { Field } from "@/components/ui/label";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage, type FormState } from "@/components/ui/form-message";
import { createClient } from "@/lib/supabase/client";
import { publicAssetUrl } from "@/lib/storage";
import { cn } from "@/lib/utils";
import { locales, type Locale } from "@/i18n/config";
import type { CampaignTranslations } from "@/lib/campaign-text";
import { saveCampaign } from "./actions";

type Localized = Partial<Record<Locale, string>>;

export type CampaignFormValues = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  prize_name: string;
  prize_description: string | null;
  prize_image_path: string | null;
  digits: number;
  range_start: number;
  range_end: number;
  max_numbers_per_registration: number;
  ticket_mode: "per_number" | "combined";
  registration_opens_at: string | null;
  registration_closes_at: string | null;
  draw_at: string | null;
  contact_phone: string | null;
  whatsapp_number: string | null;
  reservation_minutes: number | null;
  ticket_price: number;
  payment_instructions: Localized;
  terms: Localized;
  eligibility: Localized;
  privacy_notice: Localized;
  allow_proof_upload: boolean;
  translations: CampaignTranslations;
};

const STEPS = ["basics", "prize", "numbers", "dates", "payment"] as const;
const DURATIONS = ["15", "30", "60", "1440", "2880"];

/** ISO timestamp -> value for <input type="datetime-local"> in Curaçao time (UTC-4). */
function toCuracaoInput(iso: string | null | undefined) {
  if (!iso) return "";
  return new Date(new Date(iso).getTime() - 4 * 3600 * 1000).toISOString().slice(0, 16);
}

function slugify(v: string) {
  return v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function LocalizedText({
  name,
  label,
  values,
  rows = 3,
  hint,
}: {
  name: string;
  label: string;
  values: Localized;
  rows?: number;
  hint?: string;
}) {
  const [lang, setLang] = useState<Locale>("pap");
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium">{label}</span>
        <div role="tablist" aria-label={label} className="flex rounded-md border p-0.5 text-xs">
          {locales.map((l) => (
            <button
              key={l}
              type="button"
              role="tab"
              aria-selected={lang === l}
              onClick={() => setLang(l)}
              className={cn("rounded px-2 py-1 uppercase", lang === l ? "bg-primary text-primary-foreground" : "hover:bg-accent")}
            >
              {l}
            </button>
          ))}
        </div>
      </div>
      {locales.map((l) => (
        <Textarea
          key={l}
          name={`${name}_${l}`}
          defaultValue={values[l] ?? ""}
          rows={rows}
          hidden={lang !== l}
          aria-label={`${label} (${l.toUpperCase()})`}
        />
      ))}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function CampaignForm({
  orgId,
  campaign,
  numbersLocked,
  defaultReservationMinutes,
}: {
  orgId: string;
  campaign: CampaignFormValues | null;
  numbersLocked: boolean;
  defaultReservationMinutes: number;
}) {
  const t = useTranslations();
  const [state, action] = useActionState<FormState, FormData>(saveCampaign, null);
  const formRef = useRef<HTMLFormElement>(null);
  const [step, setStep] = useState(0);
  const editing = Boolean(campaign);

  const [name, setName] = useState(campaign?.name ?? "");
  const [slug, setSlug] = useState(campaign?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(editing);
  const [digits, setDigits] = useState(campaign?.digits ?? 3);
  const [rangeStart, setRangeStart] = useState(String(campaign?.range_start ?? 0));
  const [rangeEnd, setRangeEnd] = useState(String(campaign?.range_end ?? 999));
  const [imagePath, setImagePath] = useState(campaign?.prize_image_path ?? "");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const initialMinutes =
    campaign === null ? String(defaultReservationMinutes) : campaign.reservation_minutes === null ? "none" : String(campaign.reservation_minutes);
  const [reservation, setReservation] = useState(DURATIONS.includes(initialMinutes) || initialMinutes === "none" ? initialMinutes : "custom");

  const fe = state?.fieldErrors ?? {};
  const total = Math.max(0, Number(rangeEnd) - Number(rangeStart) + 1);

  function stepElement(i: number) {
    return formRef.current?.querySelector<HTMLElement>(`[data-step="${i}"]`) ?? null;
  }

  /** Validates the fields of one step; shows the browser's message on the first invalid field. */
  function validateStep(i: number) {
    const el = stepElement(i);
    if (!el) return true;
    const fields = Array.from(el.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("input, textarea, select"));
    for (const f of fields) {
      if (!f.checkValidity()) {
        setStep(i);
        requestAnimationFrame(() => f.reportValidity());
        return false;
      }
    }
    return true;
  }

  async function onUpload(file: File | undefined) {
    if (!file) return;
    setUploadError(null);
    if (file.size > 5 * 1024 * 1024 || !["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setUploadError(t("campaigns.imageRules"));
      return;
    }
    setUploading(true);
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `${orgId}/campaigns/${crypto.randomUUID()}.${ext}`;
    const { error } = await createClient().storage.from("public-assets").upload(path, file, { contentType: file.type });
    setUploading(false);
    if (error) {
      setUploadError(t("errors.generic"));
      return;
    }
    setImagePath(path);
  }

  const imageUrl = publicAssetUrl(imagePath);

  return (
    <form
      ref={formRef}
      action={action}
      noValidate
      onSubmit={(e) => {
        for (let i = 0; i < STEPS.length; i++) {
          if (!validateStep(i)) {
            e.preventDefault();
            return;
          }
        }
      }}
      className="space-y-6"
    >
      {campaign ? <input type="hidden" name="id" value={campaign.id} /> : null}

      <ol className="grid grid-cols-5 gap-2" aria-label={t("campaigns.steps.label")}>
        {STEPS.map((s, i) => (
          <li key={s}>
            <button
              type="button"
              onClick={() => {
                if (i <= step || editing) setStep(i);
                else if (Array.from({ length: i - step }, (_, k) => step + k).every((k) => validateStep(k))) setStep(i);
              }}
              aria-current={step === i ? "step" : undefined}
              className={cn(
                "flex w-full flex-col items-start gap-1 border-t-4 pt-2 text-left text-xs",
                i <= step ? "border-gold" : "border-muted",
              )}
            >
              <span className="text-muted-foreground">{i + 1}</span>
              <span className={cn("hidden font-medium sm:block", step === i && "text-foreground")}>{t(`campaigns.steps.${s}`)}</span>
            </button>
          </li>
        ))}
      </ol>
      <h2 className="text-lg font-semibold sm:hidden">{t(`campaigns.steps.${STEPS[step]}`)}</h2>

      {/* Step 1: basics */}
      <section data-step={0} hidden={step !== 0} className="grid gap-4 md:grid-cols-2">
        <Field label={t("campaigns.fields.name")} htmlFor="name" error={fe.name}>
          <Input
            id="name"
            name="name"
            required
            minLength={2}
            maxLength={160}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (!slugTouched) setSlug(slugify(e.target.value));
            }}
          />
        </Field>
        <Field label={t("campaigns.fields.slug")} htmlFor="slug" hint={t("campaigns.fields.slugHint")} error={fe.slug}>
          <Input
            id="slug"
            name="slug"
            required
            pattern="[a-z0-9][a-z0-9\-]{1,80}"
            value={slug}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(e.target.value.toLowerCase());
            }}
          />
        </Field>
        <div className="md:col-span-2">
          <Field label={t("campaigns.fields.description")} htmlFor="description">
            <Textarea id="description" name="description" rows={4} maxLength={4000} defaultValue={campaign?.description ?? ""} />
          </Field>
          <Field label={`${t("campaigns.fields.description")} (Español, ${t("common.optional")})`} htmlFor="description_es">
            <Textarea id="description_es" name="description_es" rows={3} maxLength={4000} defaultValue={campaign?.translations?.es?.description ?? ""} />
          </Field>
        </div>
      </section>

      {/* Step 2: prize */}
      <section data-step={1} hidden={step !== 1} className="grid gap-4 md:grid-cols-2">
        <div className="space-y-4">
          <Field label={t("campaigns.fields.prizeName")} htmlFor="prize_name" error={fe.prize_name}>
            <Input id="prize_name" name="prize_name" required maxLength={200} defaultValue={campaign?.prize_name ?? ""} />
          </Field>
          <Field label={t("campaigns.fields.prizeDescription")} htmlFor="prize_description">
            <Textarea id="prize_description" name="prize_description" rows={5} maxLength={4000} defaultValue={campaign?.prize_description ?? ""} />
          </Field>
          <Field label={`${t("campaigns.fields.prizeName")} (Español, ${t("common.optional")})`} htmlFor="prize_name_es">
            <Input id="prize_name_es" name="prize_name_es" maxLength={200} defaultValue={campaign?.translations?.es?.prize_name ?? ""} />
          </Field>
          <Field label={`${t("campaigns.fields.prizeDescription")} (Español, ${t("common.optional")})`} htmlFor="prize_description_es">
            <Textarea id="prize_description_es" name="prize_description_es" rows={4} maxLength={4000} defaultValue={campaign?.translations?.es?.prize_description ?? ""} />
          </Field>
        </div>
        <div className="space-y-2">
          <span className="text-sm font-medium">{t("campaigns.fields.prizeImage")}</span>
          <input type="hidden" name="prize_image_path" value={imagePath} />
          <div className="flex aspect-video items-center justify-center overflow-hidden rounded-lg border border-dashed bg-muted/40">
            {imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- user-uploaded image of unknown size
              <img src={imageUrl} alt={t("campaigns.fields.prizeImage")} className="h-full w-full object-cover" />
            ) : (
              <ImagePlus className="size-8 text-muted-foreground" aria-hidden />
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm hover:bg-accent">
              {uploading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ImagePlus className="size-4" aria-hidden />}
              {t("campaigns.uploadImage")}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                disabled={uploading}
                onChange={(e) => onUpload(e.target.files?.[0])}
              />
            </label>
            {imagePath ? (
              <Button type="button" variant="ghost" size="sm" onClick={() => setImagePath("")}>
                <Trash2 /> {t("common.remove")}
              </Button>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">{uploadError ?? t("campaigns.imageRules")}</p>
        </div>
      </section>

      {/* Step 3: numbers */}
      <section data-step={2} hidden={step !== 2} className="grid gap-4 md:grid-cols-2">
        <Field
          label={t("campaigns.fields.digits")}
          htmlFor="digits"
          hint={numbersLocked ? t("campaigns.numbersLocked") : t("campaigns.fields.digitsHint")}
        >
          <NativeSelect
            id="digits"
            name="digits"
            value={digits}
            disabled={numbersLocked}
            onChange={(e) => {
              const d = Number(e.target.value);
              const oldMax = 10 ** digits - 1;
              setDigits(d);
              if (Number(rangeEnd) === oldMax || Number(rangeEnd) > 10 ** d - 1) setRangeEnd(String(10 ** d - 1));
              if (Number(rangeStart) > 10 ** d - 1) setRangeStart("0");
            }}
          >
            {[2, 3, 4, 5, 6, 7].map((d) => (
              <option key={d} value={d}>
                {t("campaigns.digitsOption", { digits: d, from: "0".repeat(d), to: "9".repeat(d) })}
              </option>
            ))}
          </NativeSelect>
          {numbersLocked ? <input type="hidden" name="digits" value={digits} /> : null}
        </Field>
        <Field label={t("campaigns.fields.ticketMode")} htmlFor="ticket_mode">
          <NativeSelect id="ticket_mode" name="ticket_mode" defaultValue={campaign?.ticket_mode ?? "combined"}>
            <option value="combined">{t("campaigns.ticketMode.combined")}</option>
            <option value="per_number">{t("campaigns.ticketMode.per_number")}</option>
          </NativeSelect>
        </Field>
        <Field label={t("campaigns.fields.rangeStart")} htmlFor="range_start" error={fe.range_start}>
          <Input
            id="range_start"
            name="range_start"
            type="number"
            inputMode="numeric"
            min={0}
            max={10 ** digits - 1}
            required
            value={rangeStart}
            onChange={(e) => setRangeStart(e.target.value)}
          />
        </Field>
        <Field label={t("campaigns.fields.rangeEnd")} htmlFor="range_end" error={fe.range_end}>
          <Input
            id="range_end"
            name="range_end"
            type="number"
            inputMode="numeric"
            min={Number(rangeStart) || 0}
            max={10 ** digits - 1}
            required
            value={rangeEnd}
            onChange={(e) => setRangeEnd(e.target.value)}
          />
        </Field>
        <p className="text-sm text-muted-foreground md:col-span-2">
          {t("campaigns.rangeSummary", {
            total: total.toLocaleString("en-US"),
            from: String(Number(rangeStart) || 0).padStart(digits, "0"),
            to: String(Number(rangeEnd) || 0).padStart(digits, "0"),
          })}
        </p>
        <Field label={t("campaigns.fields.maxPerRegistration")} htmlFor="max_numbers_per_registration">
          <Input
            id="max_numbers_per_registration"
            name="max_numbers_per_registration"
            type="number"
            min={1}
            max={500}
            required
            defaultValue={campaign?.max_numbers_per_registration ?? 20}
          />
        </Field>
      </section>

      {/* Step 4: dates and contact */}
      <section data-step={3} hidden={step !== 3} className="grid gap-4 md:grid-cols-3">
        <Field label={t("campaigns.fields.opensAt")} htmlFor="registration_opens_at" hint={t("campaigns.curacaoTime")}>
          <Input id="registration_opens_at" name="registration_opens_at" type="datetime-local" defaultValue={toCuracaoInput(campaign?.registration_opens_at)} />
        </Field>
        <Field label={t("campaigns.fields.closesAt")} htmlFor="registration_closes_at" error={fe.registration_closes_at}>
          <Input id="registration_closes_at" name="registration_closes_at" type="datetime-local" defaultValue={toCuracaoInput(campaign?.registration_closes_at)} />
        </Field>
        <Field label={t("campaigns.fields.drawAt")} htmlFor="draw_at" error={fe.draw_at}>
          <Input id="draw_at" name="draw_at" type="datetime-local" defaultValue={toCuracaoInput(campaign?.draw_at)} />
        </Field>
        <Field label={t("campaigns.fields.contactPhone")} htmlFor="contact_phone" error={fe.contact_phone}>
          <Input id="contact_phone" name="contact_phone" type="tel" placeholder="+599 9 …" defaultValue={campaign?.contact_phone ?? ""} />
        </Field>
        <Field label={t("campaigns.fields.whatsappNumber")} htmlFor="whatsapp_number" error={fe.whatsapp_number}>
          <Input id="whatsapp_number" name="whatsapp_number" type="tel" placeholder="+599 9 …" defaultValue={campaign?.whatsapp_number ?? ""} />
        </Field>
        <Field label={t("campaigns.fields.reservation")} htmlFor="reservation_minutes" hint={t("campaigns.fields.reservationHint")}>
          <NativeSelect id="reservation_minutes" name="reservation_minutes" value={reservation} onChange={(e) => setReservation(e.target.value)}>
            <option value="none">{t("campaigns.noReservation")}</option>
            {DURATIONS.map((d) => (
              <option key={d} value={d}>{t(`settings.durations.${d}`)}</option>
            ))}
            <option value="custom">{t("campaigns.customDuration")}</option>
          </NativeSelect>
        </Field>
        {reservation === "custom" ? (
          <Field label={t("campaigns.fields.customMinutes")} htmlFor="reservation_custom">
            <Input
              id="reservation_custom"
              name="reservation_custom"
              type="number"
              min={5}
              max={43200}
              required
              defaultValue={DURATIONS.includes(initialMinutes) || initialMinutes === "none" ? "" : initialMinutes}
            />
          </Field>
        ) : null}
      </section>

      {/* Step 5: payment and terms */}
      <section data-step={4} hidden={step !== 4} className="grid gap-4 md:grid-cols-2">
        <Field label={t("campaigns.fields.price")} htmlFor="ticket_price" error={fe.ticket_price}>
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">XCG</span>
            <Input id="ticket_price" name="ticket_price" type="number" inputMode="decimal" min={0} step="0.01" required defaultValue={campaign?.ticket_price ?? ""} />
          </div>
        </Field>
        <label className="flex items-center gap-3 self-end pb-2 text-sm">
          <input type="checkbox" name="allow_proof_upload" defaultChecked={campaign?.allow_proof_upload ?? false} className="size-4 accent-[var(--gold)]" />
          {t("campaigns.fields.allowProof")}
        </label>
        <div className="md:col-span-2">
          <LocalizedText name="payment_instructions" label={t("campaigns.fields.paymentInstructions")} values={campaign?.payment_instructions ?? {}} />
        </div>
        <div className="md:col-span-2">
          <LocalizedText name="terms" label={t("campaigns.fields.terms")} values={campaign?.terms ?? {}} rows={6} />
        </div>
        <LocalizedText name="eligibility" label={t("campaigns.fields.eligibility")} values={campaign?.eligibility ?? {}} />
        <LocalizedText name="privacy_notice" label={t("campaigns.fields.privacy")} values={campaign?.privacy_notice ?? {}} />
      </section>

      <FormMessage state={state} />

      <div className="flex items-center gap-2 border-t pt-4">
        {step > 0 ? (
          <Button type="button" variant="outline" onClick={() => setStep(step - 1)}>
            <ChevronLeft /> {t("common.back")}
          </Button>
        ) : null}
        <div className="ml-auto flex gap-2">
          {editing && step < STEPS.length - 1 ? (
            <SubmitButton variant="outline">{t("common.save")}</SubmitButton>
          ) : null}
          {step < STEPS.length - 1 ? (
            <Button type="button" onClick={() => validateStep(step) && setStep(step + 1)}>
              {t("campaigns.next")} <ChevronRight />
            </Button>
          ) : (
            <SubmitButton variant="gold">{editing ? t("common.save") : t("campaigns.createDraft")}</SubmitButton>
          )}
        </div>
      </div>
    </form>
  );
}
