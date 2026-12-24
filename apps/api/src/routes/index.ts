import { Router } from "express";

import type { Services } from "../container.js";
import { createAuthModule } from "../modules/auth/auth.module.js";
import type { Guards } from "../middleware/guards.js";
import { createAuditModule } from "../modules/audit/audit.module.js";
import { createOrganizationModule } from "../modules/organization/organization.module.js";
import { createAdminOrganizationModule } from "../modules/platform/platform-organization.module.js";
import { createAdminUserModule } from "../modules/platform/platform-user.module.js";
import { createAdminObservabilityModule } from "../modules/platform/platform-observability.module.js";
import { createBotModule } from "../modules/bot/bot.module.js";

export function createApiRouter(services: Services, guards: Guards): Router {
  const router = Router();

  router.use(
    "/auth",
    createAuthModule(services.auth, guards.authenticate, guards.createAuthRateLimit),
  );
  router.use(
    "/orgs",
    createOrganizationModule(
      services.organization,
      services.invitation,
      guards,
      services.membership,
    ),
  );
  router.use("/orgs", createAuditModule(services.audit, guards));
  router.use("/orgs", createBotModule(services.bot, guards));
  router.use("/admin/orgs", createAdminOrganizationModule(services.adminOrganization, guards));
  router.use("/admin/users", createAdminUserModule(services.adminUser, guards));
  router.use(
    "/admin",
    createAdminObservabilityModule(services.adminAudit, services.adminJob, guards),
  );
  return router;
}
