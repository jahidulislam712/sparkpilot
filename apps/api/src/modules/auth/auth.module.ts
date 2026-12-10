import type { RequestHandler, Router } from "express";

import { createAuthController } from "./auth.controller.js";
import { createAuthRouter } from "./auth.routes.js";
import type { AuthService } from "./auth.service.js";

export function createAuthModule(
  service: AuthService,
  authenticate: RequestHandler,
  authRateLimit: RequestHandler,
): Router {
  const controller = createAuthController(service);

  return createAuthRouter(controller, authenticate, authRateLimit);
}
