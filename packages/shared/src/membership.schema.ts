import { z } from "zod";

export const MemberRole = {
  OWNER: "OWNER",
  ADMIN: "ADMIN",
  AGENT: "AGENT",
  VIEWER: "VIEWER",
} as const;

export type MemberRole = (typeof MemberRole)[keyof typeof MemberRole];
export const Permission = {
  ORGANIZATION_READ: "organization:read",
  ORGANIZATION_UPDATE: "organization:update",
  ORGANIZATION_DELETE: "organization:delete",
  MEMBERS_READ: "members:read",
  MEMBERS_INVITE: "members:invite",
  MEMBERS_CHANGE_ROLE: "members:change-role",
  MEMBERS_REMOVE: "members:remove",
  BOTS_READ: "bots:read",
  BOTS_CREATE: "bots:create",
  BOTS_UPDATE: "bots:update",
  BOTS_DELETE: "bots:delete",
  KNOWLEDGE_READ: "knowledge:read",
  KNOWLEDGE_CREATE: "knowledge:create",
  KNOWLEDGE_UPDATE: "knowledge:update",
  KNOWLEDGE_DELETE: "knowledge:delete",
  CONVERSATIONS_READ: "conversations:read",
  CONVERSATIONS_REPLY: "conversations:reply",
  CONVERSATIONS_ASSIGN: "conversations:assign",
  CONVERSATIONS_CLOSE: "conversations:close",
  TICKETS_READ: "tickets:read",
  TICKETS_UPDATE: "tickets:update",
  TICKETS_ASSIGN: "tickets:assign",
  LEADS_READ: "leads:read",
  LEADS_UPDATE: "leads:update",
  LEADS_DELETE: "leads:delete",
  BILLING_READ: "billing:read",
  BILLING_MANAGE: "billing:manage",
  AUDIT_LOGS_READ: "audit-logs:read",
} as const;

export type Permission = (typeof Permission)[keyof typeof Permission];

const allPermissions: readonly Permission[] = Object.values(Permission);

export const ROLE_PERMISSIONS: Record<MemberRole, readonly Permission[]> = {
  [MemberRole.OWNER]: allPermissions,
  [MemberRole.ADMIN]: [
    Permission.ORGANIZATION_READ,
    Permission.ORGANIZATION_UPDATE,
    Permission.MEMBERS_READ,
    Permission.MEMBERS_INVITE,
    Permission.MEMBERS_CHANGE_ROLE,
    Permission.MEMBERS_REMOVE,
    Permission.BOTS_READ,
    Permission.BOTS_CREATE,
    Permission.BOTS_UPDATE,
    Permission.BOTS_DELETE,
    Permission.KNOWLEDGE_READ,
    Permission.KNOWLEDGE_CREATE,
    Permission.KNOWLEDGE_UPDATE,
    Permission.KNOWLEDGE_DELETE,
    Permission.CONVERSATIONS_READ,
    Permission.CONVERSATIONS_REPLY,
    Permission.CONVERSATIONS_ASSIGN,
    Permission.CONVERSATIONS_CLOSE,
    Permission.TICKETS_READ,
    Permission.TICKETS_UPDATE,
    Permission.TICKETS_ASSIGN,
    Permission.LEADS_READ,
    Permission.LEADS_UPDATE,
    Permission.LEADS_DELETE,
    Permission.BILLING_READ,
    Permission.AUDIT_LOGS_READ,
  ],
  [MemberRole.AGENT]: [
    Permission.ORGANIZATION_READ,
    Permission.BOTS_READ,
    Permission.KNOWLEDGE_READ,
    Permission.CONVERSATIONS_READ,
    Permission.CONVERSATIONS_REPLY,
    Permission.CONVERSATIONS_ASSIGN,
    Permission.CONVERSATIONS_CLOSE,
    Permission.TICKETS_READ,
    Permission.TICKETS_UPDATE,
    Permission.TICKETS_ASSIGN,
    Permission.LEADS_READ,
    Permission.LEADS_UPDATE,
  ],
  [MemberRole.VIEWER]: [
    Permission.ORGANIZATION_READ,
    Permission.BOTS_READ,
    Permission.KNOWLEDGE_READ,
    Permission.CONVERSATIONS_READ,
    Permission.TICKETS_READ,
    Permission.LEADS_READ,
  ],
};

export function can(role: MemberRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export const organizationMemberParamsSchema = z
  .object({
    orgId: z.string().trim().min(1).max(128),
    memberId: z.string().trim().min(1).max(128),
  })
  .loose();

export type OrganizationMemberParams = z.output<typeof organizationMemberParamsSchema>;

export const changeOrganizationMemberRoleSchema = z
  .object({
    role: z.enum([MemberRole.OWNER, MemberRole.ADMIN, MemberRole.AGENT, MemberRole.VIEWER]),
  })
  .strict();

export type ChangeOrganizationMemberRoleInput = z.output<typeof changeOrganizationMemberRoleSchema>;

export interface OrganizationMemberResource {
  userId: string;
  role: MemberRole;
}

export interface OrganizationMemberListResource {
  userId: string;
  email: string;
  name: string;
  role: MemberRole;
  joinedAt: string;
}
