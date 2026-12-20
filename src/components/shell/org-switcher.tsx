"use client";
import { useTransition } from "react";
import { setActiveOrganization } from "@/app/actions/preferences";

export function OrgSwitcher({ orgs, current }: { orgs: { id: string; name: string }[]; current: string }) {
  const [pending, start] = useTransition();
  if (orgs.length < 2) return <span className="truncate text-sm font-medium">{orgs[0]?.name}</span>;
  return (
    <select
      aria-label="Organization"
      value={current}
      disabled={pending}
      onChange={(e) => start(() => setActiveOrganization(e.target.value))}
      className="max-w-48 truncate rounded-md border border-input bg-background px-2 py-1 text-sm"
    >
      {orgs.map((o) => (
        <option key={o.id} value={o.id}>
          {o.name}
        </option>
      ))}
    </select>
  );
}
