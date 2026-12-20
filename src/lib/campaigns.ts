import "server-only";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

import { CAMPAIGN_COOKIE } from "@/lib/constants";

export type CampaignOption = {
  id: string;
  name: string;
  status: Database["public"]["Enums"]["campaign_status"];
  digits: number;
  range_start: number;
  range_end: number;
  ticket_price: number;
  max_numbers_per_registration: number;
  reservation_minutes: number | null;
};

const OPTION_COLUMNS =
  "id, name, status, digits, range_start, range_end, ticket_price, max_numbers_per_registration, reservation_minutes";

export async function listCampaignOptions(supabase: SupabaseClient<Database>, orgId: string) {
  const { data } = await supabase
    .from("campaigns")
    .select(OPTION_COLUMNS)
    .eq("organization_id", orgId)
    .order("created_at", { ascending: false });
  return (data ?? []) as CampaignOption[];
}

/** Picks the campaign from ?campaign=, then the last one used (cookie), then the first open one. */
export async function resolveCampaign<T extends { id: string; status: string }>(
  campaigns: T[],
  requested: string | string[] | undefined,
  prefer: (c: T) => boolean = (c) => c.status === "active" || c.status === "paused" || c.status === "sold_out",
): Promise<T | null> {
  if (typeof requested === "string") {
    const hit = campaigns.find((c) => c.id === requested);
    if (hit) return hit;
  }
  const remembered = (await cookies()).get(CAMPAIGN_COOKIE)?.value;
  const fromCookie = campaigns.find((c) => c.id === remembered);
  if (fromCookie) return fromCookie;
  return campaigns.find(prefer) ?? campaigns[0] ?? null;
}

/** Allowed manual status changes; mirrors set_campaign_status() in the database. */
export const STATUS_TRANSITIONS: Record<string, string[]> = {
  draft: ["active", "cancelled"],
  active: ["paused", "closed", "cancelled"],
  paused: ["active", "closed", "cancelled"],
  sold_out: ["paused", "closed", "cancelled"],
  closed: ["active", "completed", "cancelled"],
  completed: [],
  cancelled: [],
};

export function campaignStatusVariant(s: string) {
  return s === "active"
    ? "success"
    : s === "draft"
      ? "secondary"
      : s === "paused" || s === "sold_out"
        ? "warning"
        : s === "cancelled"
          ? "danger"
          : "outline";
}
