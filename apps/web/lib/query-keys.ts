// Every key for tenant-owned data starts with ["org", organizationId]. The cache therefore can
// never serve one organization's data to another, and a whole organization can be dropped with
// queryClient.removeQueries({ queryKey: queryKeys.tenant(organizationId) }).
const tenant = (organizationId: string) => ["org", organizationId] as const;

export const queryKeys = {
  auth: {
    all: ["auth"] as const,
    profile: () => ["auth", "profile"] as const,
  },
  // The user's own memberships. Not tenant data: it spans organizations.
  memberships: {
    mine: () => ["memberships", "mine"] as const,
  },
  tenant,
  organizations: {
    detail: (organizationId: string) => [...tenant(organizationId), "detail"] as const,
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
};
