import { afterAll, describe, expect, it, vi } from "vitest";

import { type AuthRepository, createDatabaseClient, DuplicateEmailError } from "@sparkpilot/db";
import { AppError } from "../../../src/errors/AppError";
import { createAuthService } from "../../../src/modules/auth/auth.service";

const database = createDatabaseClient(
  "postgresql://sparkpilot:sparkpilot@127.0.0.1:5433/sparkpilot",
);

afterAll(() => database.close());

describe("auth service", () => {
  it("maps duplicate email errors to a conflict AppError", async () => {
    const authRepository = {
      register: vi.fn().mockRejectedValue(new DuplicateEmailError()),
      findUserByEmail: vi.fn(),
    } satisfies AuthRepository;

    const service = createAuthService({ authRepository });

    const error = await service
      .register({
        email: "ada@example.com",
        name: "Ada",
        password: "correct horse battery",
        organizationName: "Analytical Engines",
      })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({
      statusCode: 409,
      code: "EMAIL_ALREADY_REGISTERED",
    });
  });
});
