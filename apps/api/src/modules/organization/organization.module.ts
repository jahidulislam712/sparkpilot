import { createOrganizationController } from "./organization.controller.js";
import { createOrganizationRouter, type OrganizationGuards } from "./organization.routes.js";
import type { InvitationService } from "../organization-invitation/invitation.service.js";
import type { OrganizationService } from "./organization.service.js";

export function createOrganizationModule(
  service: OrganizationService,
  invitationService: InvitationService,
  guards: OrganizationGuards,
) {
  const controller = createOrganizationController(service, invitationService);
  return createOrganizationRouter(controller, guards);
}
