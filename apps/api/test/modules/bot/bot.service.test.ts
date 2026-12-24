import type { BotRepository } from "@sparkpilot/db";
import type { BotResource } from "@sparkpilot/shared";
import { describe, expect, it, vi } from "vitest";

import { createBotService } from "../../../../src/modules/bot/bot.service.js";

const bot: BotResource = {
  id: "bot-1",
  organizationId: "org-1",
  name: "Support",
  publicKey: "public-key",
  systemPrompt: "",
  welcomeMessage: "Hi! How can I help?",
  theme: {},
  allowedDomains: ["example.com"],
  enabledTools: [],
  embeddingModel: "fake",
  isActive: true,
  handoffEnabled: true,
  createdAt: "2026-12-24T00:00:00.000Z",
  updatedAt: "2026-12-24T00:00:00.000Z",
};

function repositoryStub(overrides: Partial<BotRepository> = {}): BotRepository {
  return {
    createBot: vi.fn().mockResolvedValue(bot),
    listBots: vi.fn().mockResolvedValue([bot]),
    findActiveBot: vi.fn().mockResolvedValue(bot),
    updateBot: vi.fn().mockResolvedValue(bot),
    softDeleteBot: vi.fn().mockResolvedValue(bot),
    ...overrides,
  };
}

describe("bot service", () => {
  it("generates a public key and uses the embedding provider", async () => {
    const repository = repositoryStub();
    const service = createBotService({ repository, embeddingModel: "gemini" });

    await service.create("org-1", {
      name: "Support",
      allowedDomains: ["example.com"],
      systemPrompt: "",
      welcomeMessage: "Hi! How can I help?",
      theme: {},
      enabledTools: [],
      isActive: true,
      handoffEnabled: true,
    });

    expect(repository.createBot).toHaveBeenCalledWith(
      "org-1",
      expect.objectContaining({
        embeddingModel: "gemini",
        publicKey: expect.any(String),
      }),
    );
  });

  it("maps missing bots to BOT_NOT_FOUND", async () => {
    const service = createBotService({
      repository: repositoryStub({ findActiveBot: vi.fn().mockResolvedValue(null) }),
    });

    await expect(service.get("org-1", "missing")).rejects.toMatchObject({
      statusCode: 404,
      code: "BOT_NOT_FOUND",
    });
  });
});
