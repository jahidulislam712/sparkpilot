import { Router } from "express";

import type { Services } from "../container.js";
import { createAuthModule } from "../modules/auth/auth.module.js";

export function createApiRouter(services: Services): Router {
  const router = Router();

  router.use("/auth", createAuthModule(services.auth));

  // router.use(
  //   "/conversations",
  //   createConversationModule(services.conversations),
  // );

  // router.use(
  //   "/billing",
  //   createBillingModule(services.billing),
  // );

  return router;
}
