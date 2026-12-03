export const MemberRole = {
  OWNER: "OWNER",
  ADMIN: "ADMIN",
  AGENT: "AGENT",
  VIEWER: "VIEWER",
} as const;

export type MemberRole = (typeof MemberRole)[keyof typeof MemberRole];
