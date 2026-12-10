import { env } from "@sparkpilot/config/env";

import {
  createDatabaseClient,
  createPlatformAdminRepository,
  PlatformAdminAlreadyExistsError,
  PlatformAdminUserUnavailableError,
  PlatformAdminUserNotFoundError,
} from "../index.js";

async function main(): Promise<void> {
  if (!env.PLATFORM_ADMIN_EMAIL) {
    throw new Error("PLATFORM_ADMIN_EMAIL is required");
  }

  const database = createDatabaseClient(env.DATABASE_URL);
  try {
    const repository = createPlatformAdminRepository(database);
    await repository.bootstrapFirstPlatformAdmin(env.PLATFORM_ADMIN_EMAIL);
  } catch (error) {
    if (error instanceof PlatformAdminAlreadyExistsError) {
      throw new Error("Platform administrator bootstrap refused: an admin already exists", {
        cause: error,
      });
    }
    if (error instanceof PlatformAdminUserNotFoundError) {
      throw new Error(
        `Platform administrator bootstrap refused: no user found for ${env.PLATFORM_ADMIN_EMAIL}`,
        { cause: error },
      );
    }
    if (error instanceof PlatformAdminUserUnavailableError) {
      throw new Error(
        "Platform administrator bootstrap refused: user must be enabled and email verified",
        { cause: error },
      );
    }
    throw error;
  } finally {
    await database.close();
  }
}

await main();
