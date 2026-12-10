export const queryKeys = {
  auth: {
    all: ["auth"] as const,
    profile: () => ["auth", "profile"] as const,
  },
  organizations: {
    all: ["organizations"] as const,
    detail: (organizationId: string) => ["organizations", organizationId] as const,
  },
  bots: {
    all: ["bots"] as const,
    list: (organizationId: string) => ["bots", "list", organizationId] as const,
    detail: (organizationId: string, botId: string) =>
      ["bots", "detail", organizationId, botId] as const,
  },
  memberships: {
    all: ["memberships"] as const,
    list: (organizationId: string) => ["memberships", "list", organizationId] as const,
  },
};
