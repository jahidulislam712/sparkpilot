import type { RequestHandler, Router } from "express";

import { createAuthController } from "./auth.controller.js";
import { createAuthRouter } from "./auth.routes.js";
import type { AuthService } from "./auth.service.js";
import type { AuthRateLimitFactory } from "../../middleware/rate-limit.js";

export function createAuthModule(
  service: AuthService,
  authenticate: RequestHandler,
  createAuthRateLimit: AuthRateLimitFactory,
): Router {
  const controller = createAuthController(service);

  return createAuthRouter(controller, authenticate, createAuthRateLimit);
}
