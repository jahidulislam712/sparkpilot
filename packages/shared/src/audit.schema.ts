export const AuditActorType = {
  USER: "user",
  PLATFORM_ADMIN: "platform_admin",
  SYSTEM: "system",
} as const;

export type AuditActorType = (typeof AuditActorType)[keyof typeof AuditActorType];

export interface AuditLogResource {
  id: string;
  organizationId: string | null;
  actorId: string | null;
  actorType: AuditActorType;
  action: string;
  targetType: string | null;
  targetId: string | null;
  metadata: Record<string, string | number | boolean | null> | null;
  ip: string | null;
  createdAt: string;
}
