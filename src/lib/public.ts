import "server-only";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { cache } from "react";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";

export const PUBLIC_STATUSES = ["active", "paused", "sold_out", "closed", "completed"] as const;
export const LIVE = ["reserved", "registered", "paid", "blocked"] as const;

export type PublicState = "reserved" | "taken";

const CAMPAIGN_COLUMNS =
  "id, organization_id, name, slug, description, prize_name, prize_description, prize_image_path, ticket_price, digits, range_start, range_end, registration_opens_at, registration_closes_at, draw_at, contact_phone, whatsapp_number, payment_instructions, terms, eligibility, privacy_notice, translations, status, reservation_minutes, max_numbers_per_registration, allow_proof_upload, organization:organizations(name, whatsapp_number, contact_phone)";

/** Campaign as shown to the public, or null when it does not exist or is not public. Uses the server key. */
export const getPublicCampaign = cache(async (slug: string) => {
  const admin = createAdminClient();
  if (!admin) return { configured: false as const, campaign: null, methods: [], available: 0 };
  const { data: campaign } = await admin
    .from("campaigns")
    .select(CAMPAIGN_COLUMNS)
    .eq("slug", slug)
    .in("status", [...PUBLIC_STATUSES])
    .maybeSingle();
  if (!campaign) return { configured: true as const, campaign: null, methods: [], available: 0 };
  const [{ data: methods }, { count }] = await Promise.all([
    admin
      .from("payment_methods")
      .select("id, kind, name, instructions")
      .eq("organization_id", campaign.organization_id)
      .eq("active", true)
      .order("sort_order"),
    admin
      .from("tickets")
      .select("id", { count: "exact", head: true })
      .eq("campaign_id", campaign.id)
      .in("status", [...LIVE]),
  ]);
  const total = campaign.range_end - campaign.range_start + 1;
  return { configured: true as const, campaign, methods: methods ?? [], available: Math.max(0, total - (count ?? 0)) };
});

export type PublicCampaign = NonNullable<Awaited<ReturnType<typeof getPublicCampaign>>["campaign"]>;

/** Taken numbers in [from, to] with a coarse public state. Never returns customer data. */
export async function getPublicNumbers(campaignId: string, from: number, to: number) {
  const admin = createAdminClient();
  if (!admin) return [] as { number: number; state: PublicState }[];
  const { data } = await admin
    .from("tickets")
    .select("number, status")
    .eq("campaign_id", campaignId)
    .gte("number", from)
    .lte("number", Math.min(to, from + 999))
    .in("status", [...LIVE]);
  return (data ?? []).map((r) => ({ number: r.number, state: (r.status === "reserved" ? "reserved" : "taken") as PublicState }));
}

/** Whether registration is open right now, and why not. */
export function registrationWindow(c: Pick<PublicCampaign, "status" | "registration_opens_at" | "registration_closes_at">, now = Date.now()) {
  if (c.status === "sold_out") return "sold_out" as const;
  if (c.status !== "active") return "closed" as const;
  if (c.registration_opens_at && now < new Date(c.registration_opens_at).getTime()) return "not_yet" as const;
  if (c.registration_closes_at && now > new Date(c.registration_closes_at).getTime()) return "closed" as const;
  return "open" as const;
}

/** Keyed hash of the visitor's IP for rate limiting; the IP itself is never stored. */
export async function visitorHash() {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "unknown";
  return createHmac("sha256", process.env.SUPABASE_SECRET_KEY ?? "mi-lot").update(ip).digest("hex");
}

export function newAccessToken() {
  return randomBytes(24).toString("base64url");
}

export function sha256Hex(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

/** Optional Cloudflare Turnstile check; skipped when no secret is configured. */
export async function verifyTurnstile(token: string | null) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return true;
  if (!token) return false;
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret, response: token }),
    });
    const json = (await res.json()) as { success?: boolean };
    return json.success === true;
  } catch {
    return false;
  }
}

export function localized(value: unknown, locale: string): string | null {
  const o = (value ?? {}) as Record<string, string>;
  return o[locale] || o.pap || o.es || o.nl || o.en || null;
}
