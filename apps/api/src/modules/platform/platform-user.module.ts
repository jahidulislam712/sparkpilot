import type { Router } from "express";

import { createAdminUserController } from "./platform-user.controller.js";
import { createAdminUserRouter, type AdminUserGuards } from "./platform-user.routes.js";
import type { AdminUserService } from "./platform-user.service.js";

export function createAdminUserModule(service: AdminUserService, guards: AdminUserGuards): Router {
  const controller = createAdminUserController(service);
  return createAdminUserRouter(controller, guards);
}
