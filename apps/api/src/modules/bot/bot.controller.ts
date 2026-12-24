import type { Request, RequestHandler } from "express";

import type {
  BotParams,
  CreateBotInput,
  UpdateBotInput,
  BotCollectionParams,
} from "@sparkpilot/shared";

import { AppError } from "../../errors/AppError.js";
import { getValidatedBody, getValidatedParams } from "../../middleware/validate.js";
import type { BotService } from "./bot.service.js";

export interface BotController {
  create: RequestHandler;
  list: RequestHandler;
  get: RequestHandler;
  update: RequestHandler;
  delete: RequestHandler;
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

export function createBotController(service: BotService): BotController {
  const create: RequestHandler = async (request, response) => {
    const input = getValidatedBody<CreateBotInput>(request);
    const bot = await service.create(getOrganizationId(request), input);
    response.status(201).json(bot);
  };

  const list: RequestHandler = async (request, response) => {
    getValidatedParams<BotCollectionParams>(request);
    const result = await service.list(getOrganizationId(request));
    response.status(200).json(result);
  };

  const get: RequestHandler = async (request, response) => {
    const { botId } = getValidatedParams<BotParams>(request);
    const bot = await service.get(getOrganizationId(request), botId);
    response.status(200).json(bot);
  };

  const update: RequestHandler = async (request, response) => {
    const { botId } = getValidatedParams<BotParams>(request);
    const input = getValidatedBody<UpdateBotInput>(request);
    const bot = await service.update(getOrganizationId(request), botId, input);
    response.status(200).json(bot);
  };

  const deleteBot: RequestHandler = async (request, response) => {
    const { botId } = getValidatedParams<BotParams>(request);
    await service.delete(getOrganizationId(request), botId);
    response.status(204).send();
  };

  return { create, list, get, update, delete: deleteBot };
}
