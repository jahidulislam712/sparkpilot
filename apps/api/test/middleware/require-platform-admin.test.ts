import type { PlatformAdminRepository } from "@sparkpilot/db";
import type { NextFunction, Request, Response } from "express";
import { describe, expect, it, vi } from "vitest";

import { AppError } from "../../src/errors/AppError.js";
import { createRequirePlatformAdmin } from "../../src/middleware/require-platform-admin.js";

function requestWithUser(userId: string): Request {
  return { auth: { userId } } as unknown as Request;
}

describe("requirePlatformAdmin", () => {
  it("allows an enabled platform administrator", async () => {
    const repository = {
      findPlatformAdminAccess: vi.fn().mockResolvedValue({
        platformRole: "PLATFORM_ADMIN",
        disabledAt: null,
      }),
      bootstrapFirstPlatformAdmin: vi.fn(),
    } satisfies PlatformAdminRepository;
    const next = vi.fn() as NextFunction;

    await createRequirePlatformAdmin(repository)(requestWithUser("admin-1"), {} as Response, next);

    expect(repository.findPlatformAdminAccess).toHaveBeenCalledWith("admin-1");
    expect(next).toHaveBeenCalledOnce();
  });

  it("returns 403 for a normal user", async () => {
    const repository = {
      findPlatformAdminAccess: vi.fn().mockResolvedValue({
        platformRole: "USER",
        disabledAt: null,
      }),
      bootstrapFirstPlatformAdmin: vi.fn(),
    } satisfies PlatformAdminRepository;

    await expect(
      createRequirePlatformAdmin(repository)(requestWithUser("user-1"), {} as Response, vi.fn()),
    ).rejects.toMatchObject<AppError>({
      statusCode: 403,
      code: "PLATFORM_ADMIN_REQUIRED",
    });
  });

  it("returns 403 for a disabled platform administrator", async () => {
    const repository = {
      findPlatformAdminAccess: vi.fn().mockResolvedValue({
        platformRole: "PLATFORM_ADMIN",
        disabledAt: new Date("2026-12-10T00:00:00.000Z"),
      }),
      bootstrapFirstPlatformAdmin: vi.fn(),
    } satisfies PlatformAdminRepository;

    await expect(
      createRequirePlatformAdmin(repository)(requestWithUser("admin-1"), {} as Response, vi.fn()),
    ).rejects.toMatchObject<AppError>({
      statusCode: 403,
      code: "PLATFORM_ADMIN_REQUIRED",
    });
  });
});
