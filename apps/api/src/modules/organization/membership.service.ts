import {
  LastOrganizationOwnerError,
  OrganizationOwnershipRequiredError,
  type OrganizationMembershipRepository,
} from "@sparkpilot/db";
import type {
  ChangeOrganizationMemberRoleInput,
  OrganizationMemberListResource,
  OrganizationMemberResource,
} from "@sparkpilot/shared";

import { AppError } from "../../errors/AppError.js";
import type { AuditService } from "../audit/audit.service.js";

export interface MembershipService {
  list(organizationId: string): Promise<{
    data: OrganizationMemberListResource[];
    meta: { total: number };
  }>;
  changeRole(
    organizationId: string,
    memberId: string,
    input: ChangeOrganizationMemberRoleInput,
    actorId?: string,
  ): Promise<OrganizationMemberResource>;
  remove(organizationId: string, memberId: string, actorId?: string): Promise<void>;
}

interface MembershipServiceDependencies {
  repository: OrganizationMembershipRepository;
  audit?: AuditService;
}

export function createMembershipService({
  repository,
  audit,
}: MembershipServiceDependencies): MembershipService {
  return {
    async list(organizationId) {
      const data = await repository.listMembers(organizationId);
      return { data, meta: { total: data.length } };
    },

    async changeRole(organizationId, memberId, input, actorId) {
      try {
        const member = await repository.changeRole(organizationId, memberId, input, actorId);
        if (!member) {
          throw new AppError(404, "MEMBER_NOT_FOUND", "Organization member not found");
        }
        await audit?.record({
          organizationId,
          actorId: actorId ?? null,
          action: "member.role_changed",
          targetType: "user",
          targetId: memberId,
          metadata: { role: input.role },
        });
        return member;
      } catch (error) {
        if (error instanceof OrganizationOwnershipRequiredError) {
          throw new AppError(
            403,
            "ORGANIZATION_OWNER_REQUIRED",
            "Only the organization owner can transfer ownership",
          );
        }
        if (error instanceof LastOrganizationOwnerError) {
          throw new AppError(
            409,
            "LAST_OWNER_REQUIRED",
            "The last organization owner cannot be removed or demoted",
          );
        }
        throw error;
      }
    },

    async remove(organizationId, memberId, actorId) {
      try {
        const removed = await repository.removeMember(organizationId, memberId);
        if (!removed) {
          throw new AppError(404, "MEMBER_NOT_FOUND", "Organization member not found");
        }
        await audit?.record({
          organizationId,
          actorId: actorId ?? null,
          action: "member.removed",
          targetType: "user",
          targetId: memberId,
        });
      } catch (error) {
        if (error instanceof LastOrganizationOwnerError) {
          throw new AppError(
            409,
            "LAST_OWNER_REQUIRED",
            "The last organization owner cannot be removed or demoted",
          );
        }
        throw error;
      }
    },
  };
}
