import { Router, type RequestHandler } from "express";

import {
  botCollectionParamsSchema,
  botParamsSchema,
  createBotSchema,
  updateBotSchema,
  Permission,
  type Permission as PermissionType,
} from "@sparkpilot/shared";

import { validate } from "../../middleware/validate.js";
import type { BotController } from "./bot.controller.js";

export interface BotGuards {
  authenticate: RequestHandler;
  loadOrganization: RequestHandler;
  requirePermission: (permission: PermissionType) => RequestHandler;
}

export function createBotRouter(controller: BotController, guards: BotGuards): Router {
  const router = Router();

  router.post(
    "/:orgId/bots",
    guards.authenticate,
    validate({ params: botCollectionParamsSchema }),
    guards.loadOrganization,
    guards.requirePermission(Permission.BOTS_CREATE),
    validate({ body: createBotSchema }),
    controller.create,
  );
  router.get(
    "/:orgId/bots",
    guards.authenticate,
    validate({ params: botCollectionParamsSchema }),
    guards.loadOrganization,
    guards.requirePermission(Permission.BOTS_READ),
    controller.list,
  );
  router.get(
    "/:orgId/bots/:botId",
    guards.authenticate,
    validate({ params: botParamsSchema }),
    guards.loadOrganization,
    guards.requirePermission(Permission.BOTS_READ),
    controller.get,
  );
  router.patch(
    "/:orgId/bots/:botId",
    guards.authenticate,
    validate({ params: botParamsSchema }),
    guards.loadOrganization,
    guards.requirePermission(Permission.BOTS_UPDATE),
    validate({ body: updateBotSchema }),
    controller.update,
  );
  router.delete(
    "/:orgId/bots/:botId",
    guards.authenticate,
    validate({ params: botParamsSchema }),
    guards.loadOrganization,
    guards.requirePermission(Permission.BOTS_DELETE),
    controller.delete,
  );

  return router;
}
