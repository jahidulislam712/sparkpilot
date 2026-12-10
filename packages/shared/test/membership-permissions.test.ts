import { describe, expect, it } from "vitest";

import { can, MemberRole, Permission, ROLE_PERMISSIONS } from "../src/index.js";

describe("role permissions", () => {
  it.each([
    [MemberRole.OWNER, Object.values(Permission)],
    [
      MemberRole.ADMIN,
      [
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
    ],
    [
      MemberRole.AGENT,
      [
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
    ],
    [
      MemberRole.VIEWER,
      [
        Permission.ORGANIZATION_READ,
        Permission.BOTS_READ,
        Permission.KNOWLEDGE_READ,
        Permission.CONVERSATIONS_READ,
        Permission.TICKETS_READ,
        Permission.LEADS_READ,
      ],
    ],
  ] as const)("matches complete permission matrix for %s", (role, expectedPermissions) => {
    expect(ROLE_PERMISSIONS[role]).toEqual(expectedPermissions);

    for (const permission of Object.values(Permission)) {
      expect(can(role, permission)).toBe(expectedPermissions.includes(permission));
    }
  });

  it("keeps every role and permission identifier unique", () => {
    expect(Object.values(MemberRole)).toEqual(["OWNER", "ADMIN", "AGENT", "VIEWER"]);
    expect(new Set(Object.values(Permission)).size).toBe(Object.values(Permission).length);
  });
});
