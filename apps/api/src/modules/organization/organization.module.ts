import { createOrganizationController } from "./organization.controller.js";
import { createOrganizationRouter, type OrganizationGuards } from "./organization.routes.js";
import type { OrganizationService } from "./organization.service.js";

export function createOrganizationModule(service: OrganizationService, guards: OrganizationGuards) {
  const controller = createOrganizationController(service);
  return createOrganizationRouter(controller, guards);
}
