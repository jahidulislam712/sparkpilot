"use client";

import { Check, ChevronsUpDown, Loader2 } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";

import { setLastUsedOrgId } from "../../lib/last-used-org";
import { switchOrgPath } from "../../lib/org-paths";
import { Button } from "../ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import { useOrg } from "./org-provider";

function formatRole(role: string): string {
  return role.charAt(0) + role.slice(1).toLowerCase();
}

export function OrgSwitcher() {
  const { status, organizations, organization, retry } = useOrg();
  const router = useRouter();
  const pathname = usePathname();

  if (status === "loading") {
    return (
      <Button variant="ghost" disabled aria-label="Loading organizations">
        <Loader2 className="animate-spin" />
        Loading...
      </Button>
    );
  }

  if (status === "error") {
    return (
      <Button variant="ghost" onClick={retry}>
        Could not load organizations. Retry
      </Button>
    );
  }

  if (organizations.length === 0) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" aria-label="Switch organization" className="max-w-64">
            <span className="truncate">No organization</span>
            <ChevronsUpDown className="text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuItem onSelect={() => router.push("/onboarding")}>
            + New organization
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  const select = (organizationId: string) => {
    if (organizationId === organization?.id) {
      return;
    }
    setLastUsedOrgId(organizationId);
    router.push(switchOrgPath(pathname, organization?.id ?? null, organizationId));
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" aria-label="Switch organization" className="max-w-64">
          <span className="truncate">{organization?.name ?? "Select organization"}</span>
          <ChevronsUpDown className="text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel className="px-2 py-1.5 text-xs font-normal text-muted-foreground">
          Organizations
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="-mx-1 my-1 h-px bg-border" />
        {organizations.map((org) => (
          <DropdownMenuItem key={org.id} onSelect={() => select(org.id)}>
            <span className="min-w-0 flex-1 truncate">{org.name}</span>
            <span className="text-xs text-muted-foreground">{formatRole(org.role)}</span>
            <Check
              className={org.id === organization?.id ? "size-4" : "invisible size-4"}
              aria-hidden
            />
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator className="-mx-1 my-1 h-px bg-border" />
        <DropdownMenuItem onSelect={() => router.push("/onboarding")}>
          + New organization
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
