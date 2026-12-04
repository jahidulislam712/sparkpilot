import type { RequestHandler } from "express";

import type { LoginInput, RegisterInput } from "@sparkpilot/shared";

import { getValidatedBody } from "../../middleware/validate.js";
import type { AuthService } from "./auth.service.js";

export interface AuthController {
  register: RequestHandler;
  login: RequestHandler;
}

export function createAuthController(authService: AuthService): AuthController {
  const register: RequestHandler = async (request, response) => {
    const input = getValidatedBody<RegisterInput>(request);
    const account = await authService.register(input);
    response.status(201).json(account);
  };

  const login: RequestHandler = async (request, response) => {
    const input = getValidatedBody<LoginInput>(request);
    const result = await authService.login(input);
    response.status(200).json(result);
  };

  return {
    register,
    login,
  };
}
