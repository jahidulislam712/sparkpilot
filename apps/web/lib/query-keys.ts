// Every key for tenant-owned data starts with ["org", organizationId]. The cache therefore can
// never serve one organization's data to another, and a whole organization can be dropped with
// queryClient.removeQueries({ queryKey: queryKeys.tenant(organizationId) }).
const tenant = (organizationId: string) => ["org", organizationId] as const;

type PlatformListFilters = { search: string; page: number };
type OrganizationAuditFilters = {
  action: string;
  from: string;
  to: string;
  page: number;
};

export const queryKeys = {
  auth: {
    all: ["auth"] as const,
    profile: () => ["auth", "profile"] as const,
  },
  // The user's own memberships. Not tenant data: it spans organizations.
  memberships: {
    mine: () => ["memberships", "mine"] as const,
    // The onboarding inbox spans organizations and stays separate from tenant invitation caches.
    invitations: () => ["memberships", "invitations"] as const,
    deletedOrganizations: () => ["memberships", "deleted-organizations"] as const,
  },
  invitations: {
    mine: (organizationId: string) => [...tenant(organizationId), "invitations", "mine"] as const,
  },
  tenant,
  organizations: {
    detail: (organizationId: string) => [...tenant(organizationId), "detail"] as const,
  },
  auditLogs: {
    list: (organizationId: string, filters: OrganizationAuditFilters) =>
      [...tenant(organizationId), "audit-logs", "list", filters] as const,
  },
  bots: {
    all: (organizationId: string) => [...tenant(organizationId), "bots"] as const,
    list: (organizationId: string) => [...tenant(organizationId), "bots", "list"] as const,
    detail: (organizationId: string, botId: string) =>
      [...tenant(organizationId), "bots", "detail", botId] as const,
  },
  members: {
    all: (organizationId: string) => [...tenant(organizationId), "members"] as const,
    list: (organizationId: string) => [...tenant(organizationId), "members", "list"] as const,
    invitations: (organizationId: string) =>
      [...tenant(organizationId), "members", "invitations"] as const,
  },
  platform: {
    organizations: {
      all: () => ["platform", "organizations"] as const,
      list: (filters: PlatformListFilters) =>
        ["platform", "organizations", "list", filters] as const,
      detail: (organizationId: string) =>
        ["platform", "organizations", "detail", organizationId] as const,
    },
    users: {
      all: () => ["platform", "users"] as const,
      list: (filters: PlatformListFilters) => ["platform", "users", "list", filters] as const,
    },
    auditLogs: {
      list: (filters: PlatformListFilters) => ["platform", "audit-logs", "list", filters] as const,
    },
    jobs: {
      list: (filters: PlatformListFilters) => ["platform", "jobs", "list", filters] as const,
    },
  },
};
