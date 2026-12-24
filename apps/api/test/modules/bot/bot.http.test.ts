import {
  createDatabaseClient,
  type AuthSessionRepository,
  type OrganizationAccessRepository,
} from "@sparkpilot/db";
import { MemberRole, type BotResource } from "@sparkpilot/shared";
import request from "supertest";
import { afterAll, describe, expect, it, vi } from "vitest";

import { createApp } from "../../../src/app.js";
import { createAccessToken } from "../../../src/modules/auth/access-token.js";
import type { AuthService } from "../../../src/modules/auth/auth.service.js";
import type { BotService } from "../../../src/modules/bot/bot.service.js";

const database = createDatabaseClient(
  "postgresql://sparkpilot:sparkpilot@127.0.0.1:5433/sparkpilot",
);
const secret = "bot-http-test-secret-at-least-32-bytes";
const organization = {
  id: "org-1",
  name: "Analytical Engines",
  slug: "analytical-engines",
};
const bot: BotResource = {
  id: "bot-1",
  organizationId: organization.id,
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

function createAuthServiceStub(): AuthService {
  return {
    register: vi.fn(),
    login: vi.fn(),
    getProfile: vi.fn(),
    updateProfile: vi.fn(),
    changePassword: vi.fn(),
    refresh: vi.fn(),
    logout: vi.fn(),
    logoutAll: vi.fn(),
    forgotPassword: vi.fn(),
    resetPassword: vi.fn(),
    verifyEmail: vi.fn(),
    resendVerification: vi.fn(),
  };
}

function createApplication(role = MemberRole.OWNER) {
  const botService: BotService = {
    create: vi.fn().mockResolvedValue(bot),
    list: vi.fn().mockResolvedValue({ data: [bot], meta: { total: 1 } }),
    get: vi.fn().mockResolvedValue(bot),
    update: vi.fn().mockResolvedValue({ ...bot, name: "Updated" }),
    delete: vi.fn().mockResolvedValue(undefined),
  };
  const organizationAccessRepository = {
    findActiveOrganizationAccess: vi.fn(async (userId: string, organizationId: string) =>
      userId === "user-1" && organizationId === organization.id ? { organization, role } : null,
    ),
  } satisfies OrganizationAccessRepository;
  const authSessionRepository = {
    findActiveSessionByFamilyId: vi.fn(async (familyId: string) => {
      const userId = familyId.replace(/^session-/, "");
      return familyId.startsWith("session-") ? { userId, disabledAt: null } : null;
    }),
  } satisfies AuthSessionRepository;
  const app = createApp({ NODE_ENV: "test", JWT_SECRET: secret }, undefined, {
    database,
    services: {
      auth: createAuthServiceStub(),
      bot: botService,
      organizationAccessRepository,
      authRepository: authSessionRepository,
    },
  });
  return { app, botService, organizationAccessRepository };
}

async function bearerToken(userId = "user-1"): Promise<string> {
  return (await createAccessToken(userId, `session-${userId}`, { secret, ttlMinutes: 15 })).token;
}

afterAll(() => database.close());

describe("bot routes", () => {
  it("creates, lists, gets, updates, and soft deletes a bot", async () => {
    const { app, botService } = createApplication();
    const token = await bearerToken();

    const created = await request(app)
      .post(`/api/v1/orgs/${organization.id}/bots`)
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Support", allowedDomains: ["example.com"] });
    expect(created.status).toBe(201);
    expect(created.body.publicKey).toBe("public-key");
    expect(botService.create).toHaveBeenCalledWith(
      organization.id,
      expect.objectContaining({ name: "Support", allowedDomains: ["example.com"] }),
    );

    const listed = await request(app)
      .get(`/api/v1/orgs/${organization.id}/bots`)
      .set("Authorization", `Bearer ${token}`);
    expect(listed.status).toBe(200);
    expect(listed.body).toEqual({ data: [bot], meta: { total: 1 } });

    const got = await request(app)
      .get(`/api/v1/orgs/${organization.id}/bots/${bot.id}`)
      .set("Authorization", `Bearer ${token}`);
    expect(got.status).toBe(200);

    const updated = await request(app)
      .patch(`/api/v1/orgs/${organization.id}/bots/${bot.id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Updated" });
    expect(updated.status).toBe(200);
    expect(updated.body.name).toBe("Updated");

    const deleted = await request(app)
      .delete(`/api/v1/orgs/${organization.id}/bots/${bot.id}`)
      .set("Authorization", `Bearer ${token}`);
    expect(deleted.status).toBe(204);
  });

  it("rejects invalid domains", async () => {
    const { app } = createApplication();
    const token = await bearerToken();

    const response = await request(app)
      .post(`/api/v1/orgs/${organization.id}/bots`)
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Support", allowedDomains: ["https://example.com"] });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("VALIDATION_ERROR");
  });

  it("hides another organization and denies viewer writes", async () => {
    const viewer = createApplication(MemberRole.VIEWER);
    const token = await bearerToken();

    const forbidden = await request(viewer.app)
      .post(`/api/v1/orgs/${organization.id}/bots`)
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Support" });
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.code).toBe("PERMISSION_DENIED");

    const isolated = createApplication();
    const isolatedResponse = await request(isolated.app)
      .get("/api/v1/orgs/org-other/bots")
      .set("Authorization", `Bearer ${token}`);
    expect(isolatedResponse.status).toBe(404);
    expect(isolatedResponse.body.code).toBe("ORGANIZATION_NOT_FOUND");
  });
});
