import type { Request, RequestHandler } from "express";

import type {
  AcceptOrganizationInvitationInput,
  AcceptInvitationWithSignupInput,
  ChangeOrganizationMemberRoleInput,
  CreateOrganizationInput,
  CreateOrganizationInvitationInput,
  OrganizationInvitationParams,
  PreviewOrganizationInvitationInput,
  UpdateOrganizationInput,
  OrganizationMemberParams,
} from "@sparkpilot/shared";
import { MemberRole } from "@sparkpilot/shared";

import { AppError } from "../../errors/AppError.js";
import { getValidatedBody, getValidatedParams } from "../../middleware/validate.js";
import type { InvitationService } from "./organization-invitation.service.js";
import type { OrganizationService } from "./organization.service.js";
import type { MembershipService } from "./membership.service.js";
import { refreshCookieOptions } from "../auth/auth.controller.js";
import { env } from "@sparkpilot/config/env";

export interface OrganizationController {
  create: RequestHandler;
  listMine: RequestHandler;
  get: RequestHandler;
  update: RequestHandler;
  delete: RequestHandler;
  restore: RequestHandler;
  leave: RequestHandler;
  listDeletedMine: RequestHandler;
  listMembers: RequestHandler;
  changeMemberRole: RequestHandler;
  removeMember: RequestHandler;
  createInvitation: RequestHandler;
  listInvitations: RequestHandler;
  revokeInvitation: RequestHandler;
  acceptInvitation: RequestHandler;
  listMineInvitations: RequestHandler;
  acceptMineInvitation: RequestHandler;
  previewInvitation: RequestHandler;
  acceptInvitationWithSignup: RequestHandler;
}

function getUserId(request: Request): string {
  if (!request.auth) {
    throw new AppError(401, "ACCESS_TOKEN_REQUIRED", "Bearer access token is required");
  }
  return request.auth.userId;
}

function getOrganizationId(request: Request): string {
  if (!request.org) {
    throw new AppError(
      403,
      "ORGANIZATION_CONTEXT_REQUIRED",
      "Organization access must be loaded before handling this request",
    );
  }
  return request.org.id;
}

function getOrganizationName(request: Request): string {
  if (!request.org) {
    throw new AppError(
      403,
      "ORGANIZATION_CONTEXT_REQUIRED",
      "Organization access must be loaded before handling this request",
    );
  }
  return request.org.name;
}

export function createOrganizationController(
  service: OrganizationService,
  invitationService: InvitationService,
  membershipService: MembershipService,
): OrganizationController {
  const create: RequestHandler = async (request, response) => {
    const input = getValidatedBody<CreateOrganizationInput>(request);
    const organization = await service.create(getUserId(request), input);
    response.status(201).json(organization);
  };

  const listMine: RequestHandler = async (request, response) => {
    const result = await service.listMine(getUserId(request));
    response.status(200).json(result);
  };

  const get: RequestHandler = async (request, response) => {
    const organization = await service.get(getOrganizationId(request));
    response.status(200).json(organization);
  };

  const update: RequestHandler = async (request, response) => {
    const input = getValidatedBody<UpdateOrganizationInput>(request);
    const organization = await service.update(getOrganizationId(request), input);
    response.status(200).json(organization);
  };

  const deleteOrganization: RequestHandler = async (request, response) => {
    await service.delete(getOrganizationId(request), getUserId(request));
    response.status(204).send();
  };

  const restore: RequestHandler = async (request, response) => {
    const { orgId } = getValidatedParams<{ orgId: string }>(request);
    const organization = await service.restore(orgId, getUserId(request));
    response.status(200).json(organization);
  };

  const leave: RequestHandler = async (request, response) => {
    const { orgId } = getValidatedParams<{ orgId: string }>(request);
    await service.leave(orgId, getUserId(request));
    response.status(204).send();
  };

  const listDeletedMine: RequestHandler = async (request, response) => {
    const result = await service.listDeletedMine(getUserId(request));
    response.status(200).json(result);
  };

  const listMembers: RequestHandler = async (request, response) => {
    const result = await membershipService.list(getOrganizationId(request));
    response.status(200).json(result);
  };

  const changeMemberRole: RequestHandler = async (request, response) => {
    const { memberId } = getValidatedParams<OrganizationMemberParams>(request);
    const input = getValidatedBody<ChangeOrganizationMemberRoleInput>(request);
    if (input.role === MemberRole.OWNER && request.org?.role !== MemberRole.OWNER) {
      throw new AppError(
        403,
        "ORGANIZATION_OWNER_REQUIRED",
        "Only the organization owner can transfer ownership",
      );
    }
    const member = await membershipService.changeRole(
      getOrganizationId(request),
      memberId,
      input,
      getUserId(request),
    );
    response.status(200).json(member);
  };

  const removeMember: RequestHandler = async (request, response) => {
    const { memberId } = getValidatedParams<OrganizationMemberParams>(request);
    await membershipService.remove(getOrganizationId(request), memberId, getUserId(request));
    response.status(204).send();
  };

  const createInvitation: RequestHandler = async (request, response) => {
    const input = getValidatedBody<CreateOrganizationInvitationInput>(request);
    const invitation = await invitationService.create(
      getOrganizationId(request),
      getOrganizationName(request),
      getUserId(request),
      input,
    );
    response.status(201).json(invitation);
  };

  const listInvitations: RequestHandler = async (request, response) => {
    const data = await invitationService.listPending(getOrganizationId(request));
    response.status(200).json({ data, meta: { total: data.length } });
  };

  const revokeInvitation: RequestHandler = async (request, response) => {
    const { invitationId } = getValidatedParams<OrganizationInvitationParams>(request);
    const invitation = await invitationService.revoke(
      getOrganizationId(request),
      invitationId,
      getUserId(request),
    );
    response.status(200).json(invitation);
  };

  const acceptInvitation: RequestHandler = async (request, response) => {
    const input = getValidatedBody<AcceptOrganizationInvitationInput>(request);
    const result = await invitationService.accept(getUserId(request), input);
    response.status(200).json(result);
  };

  const listMineInvitations: RequestHandler = async (request, response) => {
    const data = await invitationService.listMine(getUserId(request));
    response.status(200).json({ data, meta: { total: data.length } });
  };

  const acceptMineInvitation: RequestHandler = async (request, response) => {
    const { invitationId } = getValidatedParams<{ invitationId: string }>(request);
    const result = await invitationService.acceptMine(getUserId(request), invitationId);
    response.status(200).json(result);
  };

  const previewInvitation: RequestHandler = async (request, response) => {
    const input = getValidatedBody<PreviewOrganizationInvitationInput>(request);
    response.status(200).json(await invitationService.preview(input));
  };

  const acceptInvitationWithSignup: RequestHandler = async (request, response) => {
    const input = getValidatedBody<AcceptInvitationWithSignupInput>(request);
    const { refreshToken, refreshTokenMaxAge, ...result } =
      await invitationService.acceptWithSignup(input);
    response.cookie(env.REFRESH_TOKEN_COOKIE_NAME, refreshToken, {
      ...refreshCookieOptions,
      maxAge: refreshTokenMaxAge,
    });
    response.status(201).json(result);
  };

  return {
    create,
    listMine,
    get,
    update,
    delete: deleteOrganization,
    restore,
    leave,
    listDeletedMine,
    listMembers,
    changeMemberRole,
    removeMember,
    createInvitation,
    listInvitations,
    revokeInvitation,
    acceptInvitation,
    listMineInvitations,
    acceptMineInvitation,
    previewInvitation,
    acceptInvitationWithSignup,
  };
}
