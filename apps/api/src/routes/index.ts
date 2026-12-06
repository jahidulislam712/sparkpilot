import { Router, type RequestHandler } from "express";

import type { Services } from "../container.js";
import { createAuthModule } from "../modules/auth/auth.module.js";
import { createOrganizationModule } from "../modules/organization/organization.module.js";

export function createApiRouter(services: Services, authenticate: RequestHandler): Router {
  const router = Router();

  router.use("/auth", createAuthModule(services.auth, authenticate));
  router.use(
    "/orgs",
    createOrganizationModule({
      accessRepository: services.organizationAccessRepository,
      authenticate,
    }).router,
  );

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
