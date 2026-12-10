import { createOrganizationController } from "./organization.controller.js";
import { createOrganizationRouter, type OrganizationGuards } from "./organization.routes.js";
import type { InvitationService } from "./organization-invitation.service.js";
import type { OrganizationService } from "./organization.service.js";
import type { MembershipService } from "./membership.service.js";

export function createOrganizationModule(
  service: OrganizationService,
  invitationService: InvitationService,
  guards: OrganizationGuards,
  membershipService?: MembershipService,
) {
  const controller = createOrganizationController(
    service,
    invitationService,
    membershipService ?? {
      list: async () => ({ data: [], meta: { total: 0 } }),
      changeRole: async () => {
        throw new Error("Membership service is unavailable");
      },
      remove: async () => {
        throw new Error("Membership service is unavailable");
      },
    },
  );
  return createOrganizationRouter(controller, guards);
}
