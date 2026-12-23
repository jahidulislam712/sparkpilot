import { Router, type RequestHandler } from "express";
import type { OrganizationController } from "./organization.controller.js";
import {
  acceptOrganizationInvitationSchema,
  acceptInvitationWithSignupSchema,
  changeOrganizationMemberRoleSchema,
  createOrganizationSchema,
  createOrganizationInvitationSchema,
  organizationParamsSchema,
  organizationInvitationParamsSchema,
  organizationInvitationIdParamsSchema,
  organizationMemberParamsSchema,
  Permission,
  previewOrganizationInvitationSchema,
  updateOrganizationSchema,
} from "@sparkpilot/shared";
import { validate } from "../../middleware/validate.js";

export interface OrganizationGuards {
  authenticate: RequestHandler;
  loadOrganization: RequestHandler;
  requirePermission: (permission: Permission) => RequestHandler;
  invitationRateLimit?: RequestHandler;
  createOrganizationRateLimit?: RequestHandler;
}

export function createOrganizationRouter(
  controller: OrganizationController,
  guards: OrganizationGuards,
): Router {
  const router = Router();
  const invitationRateLimit = guards.invitationRateLimit ?? ((_request, _response, next) => next());
  const createOrganizationRateLimit =
    guards.createOrganizationRateLimit ?? ((_request, _response, next) => next());

  router.get("/", guards.authenticate, controller.listMine);
  router.post(
    "/",
    guards.authenticate,
    createOrganizationRateLimit,
    validate({ body: createOrganizationSchema }),
    controller.create,
  );

  router.post(
    "/invitations/accept",
    guards.authenticate,
    validate({ body: acceptOrganizationInvitationSchema }),
    controller.acceptInvitation,
  );
  router.get("/invitations/mine", guards.authenticate, controller.listMineInvitations);
  router.post(
    "/invitations/:invitationId/accept",
    guards.authenticate,
    validate({ params: organizationInvitationIdParamsSchema }),
    controller.acceptMineInvitation,
  );
  router.post(
    "/invitations/preview",
    invitationRateLimit,
    validate({ body: previewOrganizationInvitationSchema }),
    controller.previewInvitation,
  );
  router.post(
    "/invitations/accept-with-signup",
    invitationRateLimit,
    validate({ body: acceptInvitationWithSignupSchema }),
    controller.acceptInvitationWithSignup,
  );

  router.post(
    "/:orgId/invitations",
    guards.authenticate,
    validate({ params: organizationParamsSchema }),
    guards.loadOrganization,
    guards.requirePermission(Permission.MEMBERS_INVITE),
    validate({ body: createOrganizationInvitationSchema }),
    controller.createInvitation,
  );
  router.get(
    "/:orgId/invitations",
    guards.authenticate,
    validate({ params: organizationParamsSchema }),
    guards.loadOrganization,
    guards.requirePermission(Permission.MEMBERS_READ),
    controller.listInvitations,
  );
  router.delete(
    "/:orgId/invitations/:invitationId",
    guards.authenticate,
    validate({ params: organizationInvitationParamsSchema }),
    guards.loadOrganization,
    guards.requirePermission(Permission.MEMBERS_INVITE),
    controller.revokeInvitation,
  );

  router.get(
    "/:orgId/members",
    guards.authenticate,
    validate({ params: organizationParamsSchema }),
    guards.loadOrganization,
    guards.requirePermission(Permission.MEMBERS_READ),
    controller.listMembers,
  );
  router.patch(
    "/:orgId/members/:memberId",
    guards.authenticate,
    validate({ params: organizationMemberParamsSchema }),
    guards.loadOrganization,
    guards.requirePermission(Permission.MEMBERS_CHANGE_ROLE),
    validate({ body: changeOrganizationMemberRoleSchema }),
    controller.changeMemberRole,
  );
  router.delete(
    "/:orgId/members/:memberId",
    guards.authenticate,
    validate({ params: organizationMemberParamsSchema }),
    guards.loadOrganization,
    guards.requirePermission(Permission.MEMBERS_REMOVE),
    controller.removeMember,
  );

  router.get(
    "/:orgId",
    guards.authenticate,
    validate({ params: organizationParamsSchema }),
    guards.loadOrganization,
    guards.requirePermission(Permission.ORGANIZATION_READ),
    controller.get,
  );
  router.patch(
    "/:orgId",
    guards.authenticate,
    validate({ params: organizationParamsSchema }),
    guards.loadOrganization,
    guards.requirePermission(Permission.ORGANIZATION_UPDATE),
    validate({ body: updateOrganizationSchema }),
    controller.update,
  );
  router.delete(
    "/:orgId",
    guards.authenticate,
    validate({ params: organizationParamsSchema }),
    guards.loadOrganization,
    guards.requirePermission(Permission.ORGANIZATION_DELETE),
    controller.delete,
  );
  router.post(
    "/:orgId/restore",
    guards.authenticate,
    validate({ params: organizationParamsSchema }),
    controller.restore,
  );
  router.post(
    "/:orgId/leave",
    guards.authenticate,
    validate({ params: organizationParamsSchema }),
    controller.leave,
  );
  router.get("/deleted/mine", guards.authenticate, controller.listDeletedMine);
  return router;
}
