import {
  BarChart3, CreditCard, FileText, Grid3x3, LayoutDashboard, MessageCircle, Palette, Settings, Ticket, Trophy,
  UserPlus, Users, Contact,
  type LucideIcon,
} from "lucide-react";
import type { MemberRole } from "@/lib/session";

export type NavItem = {
  key: string;
  href: string;
  icon: LucideIcon;
  /** Phase in which the screen ships; null = available now. */
  phase: number | null;
  roles?: MemberRole[];
};

export const NAV_ITEMS: NavItem[] = [
  { key: "dashboard", href: "/dashboard", icon: LayoutDashboard, phase: null },
  { key: "campaigns", href: "/campaigns", icon: Ticket, phase: null },
  { key: "numbers", href: "/numbers", icon: Grid3x3, phase: null },
  { key: "register", href: "/register", icon: UserPlus, phase: null, roles: ["admin", "sales_agent"] },
  { key: "customers", href: "/customers", icon: Contact, phase: null },
  { key: "payments", href: "/payments", icon: CreditCard, phase: 6 },
  { key: "designer", href: "/designer", icon: Palette, phase: 4, roles: ["admin"] },
  { key: "messages", href: "/messages", icon: MessageCircle, phase: 5, roles: ["admin", "sales_agent"] },
  { key: "results", href: "/results", icon: Trophy, phase: 6 },
  { key: "reports", href: "/reports", icon: BarChart3, phase: 6 },
  { key: "users", href: "/users", icon: Users, phase: null, roles: ["admin"] },
  { key: "settings", href: "/settings", icon: Settings, phase: null, roles: ["admin"] },
];

export const MOBILE_PRIMARY = ["dashboard", "numbers", "register", "payments"];
export { FileText };
