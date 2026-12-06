import type { Request, RequestHandler } from "express";

import type { CreateOrganizationInput, UpdateOrganizationInput } from "@sparkpilot/shared";

import { AppError } from "../../errors/AppError.js";
import { getValidatedBody } from "../../middleware/validate.js";
import type { OrganizationService } from "./organization.service.js";

export interface OrganizationController {
  create: RequestHandler;
  listMine: RequestHandler;
  get: RequestHandler;
  update: RequestHandler;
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

export function createOrganizationController(service: OrganizationService): OrganizationController {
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

  return { create, listMine, get, update };
}
