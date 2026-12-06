import { Permission, createOrganizationSchema, updateOrganizationSchema } from "@sparkpilot/shared";

import { validate } from "../../middleware/validate.js";
import type {
  AuthenticatedOrganizationRouteDefinition,
  OrganizationRouteDefinition,
} from "./organization.module.js";
import type { OrganizationController } from "./organization.controller.js";

export function createOrganizationRoutes(controller: OrganizationController): {
  authenticatedRoutes: AuthenticatedOrganizationRouteDefinition[];
  routes: OrganizationRouteDefinition[];
} {
  return {
    authenticatedRoutes: [
      { method: "get", path: "/", handler: controller.listMine },
      {
        method: "post",
        path: "/",
        middleware: [validate({ body: createOrganizationSchema })],
        handler: controller.create,
      },
    ],
    routes: [
      {
        method: "get",
        path: "",
        permission: Permission.ORGANIZATION_READ,
        handler: controller.get,
      },
      {
        method: "patch",
        path: "",
        permission: Permission.ORGANIZATION_UPDATE,
        middleware: [validate({ body: updateOrganizationSchema })],
        handler: controller.update,
      },
    ],
  };
}
