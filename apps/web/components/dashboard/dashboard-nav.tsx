"use client";

import { Permission } from "@sparkpilot/shared";
import { Bot, Inbox, LayoutDashboard, Settings, Users } from "lucide-react";
import Link from "next/link";

import { orgPath } from "../../lib/org-paths";
import { Can, useOrg } from "../org/org-provider";

const navigation = [
  { href: "", label: "Overview", icon: LayoutDashboard },
  { href: "/bots", label: "Bots", icon: Bot, permission: Permission.BOTS_READ },
  {
    href: "/inbox",
    label: "Inbox",
    icon: Inbox,
    permission: Permission.CONVERSATIONS_READ,
  },
  {
    href: "/members",
    label: "Members",
    icon: Users,
    permission: Permission.MEMBERS_READ,
  },
  {
    href: "/settings",
    label: "Settings",
    icon: Settings,
    permission: Permission.ORGANIZATION_UPDATE,
  },
] as const;

export function DashboardNav() {
  const { organization } = useOrg();

  if (!organization) {
    return null;
  }

  return (
    <nav className="flex-1 space-y-1 p-3" aria-label="Dashboard navigation">
      {navigation.map((item) => {
        const link = (
          <Link
            href={orgPath(organization.id, item.href)}
            className="flex items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground hover:bg-sidebar-accent"
          >
            <item.icon className="h-4 w-4" />
            {item.label}
          </Link>
        );

        return "permission" in item ? (
          <Can key={item.href} permission={item.permission}>
            {link}
          </Can>
        ) : (
          <div key={item.href}>{link}</div>
        );
      })}
    </nav>
  );
}
