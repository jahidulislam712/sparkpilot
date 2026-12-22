import type { Router } from "express";

import { createAdminOrganizationController } from "./platform-organization.controller.js";
import {
  createAdminOrganizationRouter,
  type AdminOrganizationGuards,
} from "./platform-organization.routes.js";
import type { AdminOrganizationService } from "./platform-organization.service.js";

export function createAdminOrganizationModule(
  service: AdminOrganizationService,
  guards: AdminOrganizationGuards,
): Router {
  const controller = createAdminOrganizationController(service);
  return createAdminOrganizationRouter(controller, guards);
}
