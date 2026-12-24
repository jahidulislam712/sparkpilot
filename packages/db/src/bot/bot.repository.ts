import type { BotResource, CreateBotInput, JsonValue, UpdateBotInput } from "@sparkpilot/shared";

import type { DatabaseClient } from "../../prisma/db.js";

export interface CreateBotRepositoryInput extends CreateBotInput {
  publicKey: string;
  embeddingModel: string;
}

export interface BotRepository {
  createBot(organizationId: string, input: CreateBotRepositoryInput): Promise<BotResource>;
  listBots(organizationId: string): Promise<BotResource[]>;
  findActiveBot(organizationId: string, botId: string): Promise<BotResource | null>;
  updateBot(
    organizationId: string,
    botId: string,
    input: UpdateBotInput,
  ): Promise<BotResource | null>;
  softDeleteBot(organizationId: string, botId: string): Promise<BotResource | null>;
}

function jsonValue(value: unknown): JsonValue {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(jsonValue);
  }
  if (typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, jsonValue(item)]));
  }
  return null;
}

function botTheme(value: unknown): Record<string, JsonValue> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, jsonValue(item)]));
}

function botResource(bot: {
  id: string;
  organizationId: string;
  name: string;
  publicKey: string;
  systemPrompt: string;
  welcomeMessage: string;
  theme: unknown;
  allowedDomains: readonly string[];
  enabledTools: readonly string[];
  embeddingModel: string;
  isActive: boolean;
  handoffEnabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}): BotResource {
  return {
    id: bot.id,
    organizationId: bot.organizationId,
    name: bot.name,
    publicKey: bot.publicKey,
    systemPrompt: bot.systemPrompt,
    welcomeMessage: bot.welcomeMessage,
    theme: botTheme(bot.theme),
    allowedDomains: bot.allowedDomains,
    enabledTools: bot.enabledTools,
    embeddingModel: bot.embeddingModel,
    isActive: bot.isActive,
    handoffEnabled: bot.handoffEnabled,
    createdAt: bot.createdAt.toISOString(),
    updatedAt: bot.updatedAt.toISOString(),
  };
}

export function createBotRepository(db: DatabaseClient): BotRepository {
  return {
    async createBot(organizationId, input) {
      const bot = await db.orm.public.Bot.create({
        organizationId,
        name: input.name,
        publicKey: input.publicKey,
        systemPrompt: input.systemPrompt,
        welcomeMessage: input.welcomeMessage,
        theme: botTheme(input.theme),
        allowedDomains: input.allowedDomains,
        enabledTools: input.enabledTools,
        embeddingModel: input.embeddingModel,
        isActive: input.isActive,
        handoffEnabled: input.handoffEnabled,
      });
      return botResource(bot);
    },

    async listBots(organizationId) {
      const bots = await db.orm.public.Bot.where({ organizationId, deletedAt: null })
        .select(
          "id",
          "organizationId",
          "name",
          "publicKey",
          "systemPrompt",
          "welcomeMessage",
          "theme",
          "allowedDomains",
          "enabledTools",
          "embeddingModel",
          "isActive",
          "handoffEnabled",
          "createdAt",
          "updatedAt",
        )
        .all();
      return bots
        .map(botResource)
        .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
    },

    async findActiveBot(organizationId, botId) {
      const bot = await db.orm.public.Bot.where({
        id: botId,
        organizationId,
        deletedAt: null,
      })
        .select(
          "id",
          "organizationId",
          "name",
          "publicKey",
          "systemPrompt",
          "welcomeMessage",
          "theme",
          "allowedDomains",
          "enabledTools",
          "embeddingModel",
          "isActive",
          "handoffEnabled",
          "createdAt",
          "updatedAt",
        )
        .first();
      return bot ? botResource(bot) : null;
    },

    async updateBot(organizationId, botId, input) {
      return db.transaction(async (tx) => {
        const existing = await tx.orm.public.Bot.where({
          id: botId,
          organizationId,
          deletedAt: null,
        })
          .select("id")
          .forUpdate()
          .first();
        if (!existing) {
          return null;
        }

        await tx.orm.public.Bot.where({ id: botId, organizationId }).update({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.allowedDomains !== undefined ? { allowedDomains: input.allowedDomains } : {}),
          ...(input.systemPrompt !== undefined ? { systemPrompt: input.systemPrompt } : {}),
          ...(input.welcomeMessage !== undefined ? { welcomeMessage: input.welcomeMessage } : {}),
          ...(input.theme !== undefined ? { theme: botTheme(input.theme) } : {}),
          ...(input.enabledTools !== undefined ? { enabledTools: input.enabledTools } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(input.handoffEnabled !== undefined ? { handoffEnabled: input.handoffEnabled } : {}),
        });
        const bot = await tx.orm.public.Bot.where({ id: botId, organizationId })
          .select(
            "id",
            "organizationId",
            "name",
            "publicKey",
            "systemPrompt",
            "welcomeMessage",
            "theme",
            "allowedDomains",
            "enabledTools",
            "embeddingModel",
            "isActive",
            "handoffEnabled",
            "createdAt",
            "updatedAt",
          )
          .first();
        if (!bot) {
          return null;
        }
        return botResource(bot);
      });
    },

    async softDeleteBot(organizationId, botId) {
      return db.transaction(async (tx) => {
        const existing = await tx.orm.public.Bot.where({
          id: botId,
          organizationId,
          deletedAt: null,
        })
          .select("id")
          .forUpdate()
          .first();
        if (!existing) {
          return null;
        }

        await tx.orm.public.Bot.where({ id: botId, organizationId }).update({
          deletedAt: new Date(),
        });
        const bot = await tx.orm.public.Bot.where({ id: botId, organizationId })
          .select(
            "id",
            "organizationId",
            "name",
            "publicKey",
            "systemPrompt",
            "welcomeMessage",
            "theme",
            "allowedDomains",
            "enabledTools",
            "embeddingModel",
            "isActive",
            "handoffEnabled",
            "createdAt",
            "updatedAt",
          )
          .first();
        if (!bot) {
          return null;
        }
        return botResource(bot);
      });
    },
  };
}
