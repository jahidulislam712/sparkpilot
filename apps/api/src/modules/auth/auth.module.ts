import type { Router } from "express";

import { createAuthController } from "./auth.controller.js";
import { createAuthRouter } from "./auth.routes.js";
import type { AuthService } from "./auth.service.js";

export function createAuthModule(service: AuthService): Router {
  const controller = createAuthController(service);

  return createAuthRouter(controller);
}
