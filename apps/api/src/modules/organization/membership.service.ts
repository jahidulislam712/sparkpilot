import { LastOrganizationOwnerError, type OrganizationMembershipRepository } from "@sparkpilot/db";
import type {
  ChangeOrganizationMemberRoleInput,
  OrganizationMemberListResource,
  OrganizationMemberResource,
} from "@sparkpilot/shared";

import { AppError } from "../../errors/AppError.js";

export interface MembershipService {
  list(organizationId: string): Promise<{
    data: OrganizationMemberListResource[];
    meta: { total: number };
  }>;
  changeRole(
    organizationId: string,
    memberId: string,
    input: ChangeOrganizationMemberRoleInput,
  ): Promise<OrganizationMemberResource>;
  remove(organizationId: string, memberId: string): Promise<void>;
}

export function createMembershipService(
  repository: OrganizationMembershipRepository,
): MembershipService {
  return {
    async list(organizationId) {
      const data = await repository.listMembers(organizationId);
      return { data, meta: { total: data.length } };
    },

    async changeRole(organizationId, memberId, input) {
      try {
        const member = await repository.changeRole(organizationId, memberId, input);
        if (!member) {
          throw new AppError(404, "MEMBER_NOT_FOUND", "Organization member not found");
        }
        return member;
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

    async remove(organizationId, memberId) {
      try {
        const removed = await repository.removeMember(organizationId, memberId);
        if (!removed) {
          throw new AppError(404, "MEMBER_NOT_FOUND", "Organization member not found");
        }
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
