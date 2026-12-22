import { describe, expect, it, vi } from "vitest";

import type { PlatformUserRepository } from "@sparkpilot/db";
import { PlatformRole } from "@sparkpilot/shared";

import { AppError } from "../../../src/errors/AppError.js";
import { createAdminUserService } from "../../../src/modules/platform/platform-user.service.js";

describe("AdminUserService", () => {
  it("lists users with page pagination and search", async () => {
    const repository = {
      listUsers: vi.fn().mockResolvedValue({
        data: [
          {
            id: "user-1",
            email: "ada@example.com",
            name: "Ada",
            platformRole: PlatformRole.USER,
            emailVerifiedAt: "2026-12-22T00:00:00.000Z",
            disabledAt: null,
            lastLoginAt: null,
            createdAt: "2026-12-22T00:00:00.000Z",
            updatedAt: "2026-12-22T00:00:00.000Z",
          },
        ],
        total: 1,
      }),
      disableUserByPlatformAdmin: vi.fn(),
      enableUserByPlatformAdmin: vi.fn(),
      revokeUserRefreshTokensByPlatformAdmin: vi.fn(),
    } satisfies PlatformUserRepository;
    const service = createAdminUserService(repository);

    const result = await service.list({
      page: 1,
      limit: 20,
      search: "ada",
    });

    expect(repository.listUsers).toHaveBeenCalledWith({
      page: 1,
      limit: 20,
      search: "ada",
    });
    expect(result).toMatchObject({
      data: [{ id: "user-1", email: "ada@example.com" }],
      pagination: { mode: "page", page: 1, total: 1 },
    });
  });

  it("returns USER_NOT_FOUND for an unknown user", async () => {
    const repository = {
      listUsers: vi.fn(),
      disableUserByPlatformAdmin: vi.fn().mockResolvedValue(null),
      enableUserByPlatformAdmin: vi.fn(),
      revokeUserRefreshTokensByPlatformAdmin: vi.fn(),
    } satisfies PlatformUserRepository;
    const service = createAdminUserService(repository);

    await expect(service.disable("missing", "platform-user")).rejects.toMatchObject<AppError>({
      statusCode: 404,
      code: "USER_NOT_FOUND",
    });
  });

  it("disables and enables a user", async () => {
    const disabled = {
      id: "user-1",
      email: "ada@example.com",
      name: "Ada",
      platformRole: PlatformRole.USER,
      emailVerifiedAt: "2026-12-22T00:00:00.000Z",
      disabledAt: "2026-12-22T01:00:00.000Z",
      lastLoginAt: null,
      createdAt: "2026-12-22T00:00:00.000Z",
      updatedAt: "2026-12-22T01:00:00.000Z",
    };
    const enabled = { ...disabled, disabledAt: null };
    const repository = {
      listUsers: vi.fn(),
      disableUserByPlatformAdmin: vi.fn().mockResolvedValue(disabled),
      enableUserByPlatformAdmin: vi.fn().mockResolvedValue(enabled),
      revokeUserRefreshTokensByPlatformAdmin: vi.fn(),
    } satisfies PlatformUserRepository;
    const service = createAdminUserService(repository);

    await expect(service.disable("user-1", "platform-user")).resolves.toEqual(disabled);
    await expect(service.enable("user-1", "platform-user")).resolves.toEqual(enabled);
  });

  it("force logout revokes the user's refresh sessions", async () => {
    const repository = {
      listUsers: vi.fn(),
      disableUserByPlatformAdmin: vi.fn(),
      enableUserByPlatformAdmin: vi.fn(),
      revokeUserRefreshTokensByPlatformAdmin: vi.fn().mockResolvedValue("logged_out"),
    } satisfies PlatformUserRepository;
    const service = createAdminUserService(repository);

    await expect(service.forceLogout("user-1", "platform-user")).resolves.toBeUndefined();
    expect(repository.revokeUserRefreshTokensByPlatformAdmin).toHaveBeenCalledWith(
      "user-1",
      "platform-user",
    );
  });
});
