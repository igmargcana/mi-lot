import { getLocale, getTranslations } from "next-intl/server";
import { requireStaff } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { InviteForm } from "./invite-form";
import { MemberActions, RevokeInvitation } from "./member-row-actions";

export async function generateMetadata() {
  const t = await getTranslations("users");
  return { title: t("title") };
}

export default async function UsersPage() {
  const session = await requireStaff(["admin"]);
  const t = await getTranslations();
  const locale = await getLocale();
  const supabase = await createClient();

  const [{ data: members }, { data: invites }] = await Promise.all([
    supabase
      .from("organization_members")
      .select("id, role, active, created_at, user_id, profile:profiles(full_name, email)")
      .eq("organization_id", session.org.id)
      .order("created_at"),
    supabase
      .from("organization_invitations")
      .select("id, email, role, created_at")
      .eq("organization_id", session.org.id)
      .is("accepted_at", null)
      .order("created_at", { ascending: false }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">{t("users.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("users.subtitle")}</p>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">{t("users.invite")}</CardTitle></CardHeader>
        <CardContent><InviteForm /></CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">{t("users.members")}</CardTitle></CardHeader>
        <CardContent>
          <Table>
            <THead>
              <TR>
                <TH>{t("users.name")}</TH>
                <TH>{t("users.email")}</TH>
                <TH>{t("users.status")}</TH>
                <TH>{t("users.actions")}</TH>
              </TR>
            </THead>
            <TBody>
              {(members ?? []).map((m) => (
                <TR key={m.id}>
                  <TD className="font-medium">
                    {m.profile?.full_name ?? "—"}
                    {m.user_id === session.userId ? <span className="ml-1 text-xs text-muted-foreground">({t("users.you")})</span> : null}
                  </TD>
                  <TD className="text-muted-foreground">{m.profile?.email}</TD>
                  <TD>
                    <Badge variant={m.active ? "success" : "secondary"}>{m.active ? t("common.active") : t("common.inactive")}</Badge>
                  </TD>
                  <TD>
                    <MemberActions id={m.id} role={m.role} active={m.active} self={m.user_id === session.userId} />
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </CardContent>
      </Card>

      {invites && invites.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("users.pending")}</CardTitle>
            <CardDescription>{t("users.inviteHint")}</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <THead>
                <TR>
                  <TH>{t("users.email")}</TH>
                  <TH>{t("users.role")}</TH>
                  <TH>{t("dashboard.date")}</TH>
                  <TH />
                </TR>
              </THead>
              <TBody>
                {invites.map((i) => (
                  <TR key={i.id}>
                    <TD>{i.email}</TD>
                    <TD>{t(`roles.${i.role}`)}</TD>
                    <TD>{formatDate(i.created_at, locale)}</TD>
                    <TD className="text-right"><RevokeInvitation id={i.id} /></TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
