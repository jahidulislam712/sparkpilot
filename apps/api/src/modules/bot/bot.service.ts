import { randomBytes } from "node:crypto";

import type { BotRepository } from "@sparkpilot/db";
import type { BotResource, CreateBotInput, UpdateBotInput } from "@sparkpilot/shared";

import { AppError } from "../../errors/AppError.js";

export interface BotListResult {
  data: BotResource[];
  meta: { total: number };
}

export interface BotService {
  create(organizationId: string, input: CreateBotInput): Promise<BotResource>;
  list(organizationId: string): Promise<BotListResult>;
  get(organizationId: string, botId: string): Promise<BotResource>;
  update(organizationId: string, botId: string, input: UpdateBotInput): Promise<BotResource>;
  delete(organizationId: string, botId: string): Promise<void>;
}

export function createBotService({
  repository,
  embeddingModel = "fake",
}: {
  repository: BotRepository;
  embeddingModel?: string;
}): BotService {
  return {
    async create(organizationId, input) {
      const publicKey = randomBytes(32).toString("base64url");
      return repository.createBot(organizationId, {
        ...input,
        publicKey,
        embeddingModel,
      });
    },

    async list(organizationId) {
      const data = await repository.listBots(organizationId);
      return { data, meta: { total: data.length } };
    },

    async get(organizationId, botId) {
      const bot = await repository.findActiveBot(organizationId, botId);
      if (!bot) {
        throw new AppError(404, "BOT_NOT_FOUND", "Bot not found");
      }
      return bot;
    },

    async update(organizationId, botId, input) {
      const bot = await repository.updateBot(organizationId, botId, input);
      if (!bot) {
        throw new AppError(404, "BOT_NOT_FOUND", "Bot not found");
      }
      return bot;
    },

    async delete(organizationId, botId) {
      const bot = await repository.softDeleteBot(organizationId, botId);
      if (!bot) {
        throw new AppError(404, "BOT_NOT_FOUND", "Bot not found");
      }
    },
  };
}
