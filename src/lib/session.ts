import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

export type MemberRole = Database["public"]["Enums"]["member_role"];
export const ACTIVE_ORG_COOKIE = "mi_lot_org";

export type Membership = {
  id: string;
  role: MemberRole;
  organization: { id: string; name: string; slug: string };
};

export type SessionContext = {
  userId: string;
  email: string;
  profile: Database["public"]["Tables"]["profiles"]["Row"];
  isSuperAdmin: boolean;
  memberships: Membership[];
  org: Membership["organization"] | null;
  /** Effective role in the active organization. Super Admins act as admin everywhere. */
  role: MemberRole | null;
};

/** Loads the signed-in user, profile and active organization once per request. */
export const getSession = cache(async (): Promise<SessionContext | null> => {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  if (!claims?.sub) return null;

  const [{ data: profile }, { data: rows }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", claims.sub).single(),
    supabase
      .from("organization_members")
      .select("id, role, active, organization:organizations(id, name, slug)")
      .eq("user_id", claims.sub)
      .eq("active", true),
  ]);
  if (!profile) return null;

  const memberships: Membership[] = (rows ?? [])
    .filter((r) => r.organization)
    .map((r) => ({ id: r.id, role: r.role, organization: r.organization! }));

  let orgs = memberships.map((m) => m.organization);
  if (profile.is_super_admin) {
    const { data: all } = await supabase.from("organizations").select("id, name, slug").order("name");
    orgs = all ?? orgs;
  }

  const store = await cookies();
  const wanted = store.get(ACTIVE_ORG_COOKIE)?.value;
  const org = orgs.find((o) => o.id === wanted) ?? orgs[0] ?? null;
  const role: MemberRole | null = profile.is_super_admin
    ? "admin"
    : (memberships.find((m) => m.organization.id === org?.id)?.role ?? null);

  return {
    userId: claims.sub,
    email: String(claims.email ?? profile.email ?? ""),
    profile,
    isSuperAdmin: profile.is_super_admin,
    memberships,
    org,
    role,
  };
});

/** For staff pages: requires a session with an organization, optionally a role. */
export async function requireStaff(roles?: MemberRole[]) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!session.org || !session.role) redirect("/setup");
  if (roles && !roles.includes(session.role)) redirect("/dashboard?denied=1");
  return session as SessionContext & { org: NonNullable<SessionContext["org"]>; role: MemberRole };
}

/** Maps a Postgres exception code raised by our functions to a translation key. */
export function errorKey(message: string | undefined): string {
  const known = ["FORBIDDEN", "INVALID_EMAIL", "CANNOT_DEMOTE_SELF"];
  const code = (message ?? "").trim();
  return known.includes(code) ? `errors.${code}` : "errors.generic";
}
