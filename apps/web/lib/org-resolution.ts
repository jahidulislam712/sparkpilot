import type { OrganizationMembershipResource } from "@sparkpilot/shared";

export function findOrganization(
  organizations: readonly OrganizationMembershipResource[],
  organizationId: string,
): OrganizationMembershipResource | null {
  return organizations.find((org) => org.id === organizationId) ?? null;
}

// Where /dashboard sends the user: the last used organization if they are still a member,
// otherwise their first membership, otherwise nowhere (onboarding state).
export function resolveLandingOrganization(
  organizations: readonly OrganizationMembershipResource[],
  lastUsedId: string | null,
): OrganizationMembershipResource | null {
  return (
    (lastUsedId ? findOrganization(organizations, lastUsedId) : null) ?? organizations[0] ?? null
  );
}
