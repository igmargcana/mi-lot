"use server";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import type { FormState } from "@/components/ui/form-message";
import { errorKey, requireStaff } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/site-url";

const roleSchema = z.enum(["admin", "sales_agent", "viewer"]);

export async function inviteMember(_: FormState, form: FormData): Promise<FormState> {
  const session = await requireStaff(["admin"]);
  const t = await getTranslations();
  const parsed = z
    .object({ email: z.string().trim().toLowerCase().email(), role: roleSchema })
    .safeParse({ email: form.get("email"), role: form.get("role") });
  if (!parsed.success) return { ok: false, message: t("errors.INVALID_EMAIL") };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("invite_member", {
    p_org: session.org.id,
    p_email: parsed.data.email,
    p_role: parsed.data.role,
  });
  if (error) return { ok: false, message: t(errorKey(error.message)) };

  let message = data === "added" ? t("users.added", { email: parsed.data.email }) : t("users.invited", { email: parsed.data.email });

  // With the secret key configured, also send Supabase's invitation email.
  if (data === "invited") {
    const admin = createAdminClient();
    if (admin) {
      const { error: mailError } = await admin.auth.admin.inviteUserByEmail(parsed.data.email, {
        redirectTo: `${await siteUrl()}/auth/callback?next=/reset-password`,
      });
      if (!mailError) message += ` ${t("users.emailSent")}`;
    }
  }
  revalidatePath("/users");
  return { ok: true, message };
}

export async function updateMember(memberId: string, role: string, active: boolean): Promise<FormState> {
  await requireStaff(["admin"]);
  const t = await getTranslations();
  const parsedRole = roleSchema.safeParse(role);
  if (!parsedRole.success) return { ok: false, message: t("errors.invalid") };
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_member", { p_member: memberId, p_role: parsedRole.data, p_active: active });
  if (error) return { ok: false, message: t(errorKey(error.message)) };
  revalidatePath("/users");
  return { ok: true, message: t("common.saved") };
}

export async function revokeInvitation(id: string): Promise<FormState> {
  await requireStaff(["admin"]);
  const t = await getTranslations();
  const supabase = await createClient();
  const { error } = await supabase.from("organization_invitations").delete().eq("id", id);
  if (error) return { ok: false, message: t("errors.generic") };
  revalidatePath("/users");
  return { ok: true, message: t("common.saved") };
}
