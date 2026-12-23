"use client";

import { MemberRole } from "@sparkpilot/shared";

import { useOrg } from "../org/org-provider";

export function ReadOnlyBanner() {
  const { role } = useOrg();
  if (role !== MemberRole.VIEWER) {
    return null;
  }

  return (
    <div
      role="status"
      className="mb-4 rounded-md border bg-muted px-4 py-2 text-sm text-muted-foreground"
    >
      Read-only access: you can view organization resources but cannot make changes.
    </div>
  );
}
