import type { RequestHandler } from "express";
import type { AuthSessionRepository } from "@sparkpilot/db";

import { AppError } from "../errors/AppError.js";
import { verifyAccessToken } from "../modules/auth/access-token.js";

export interface AuthContext {
  userId: string;
}

export function createAuthenticate(
  secret: string | undefined,
  authRepository: AuthSessionRepository,
): RequestHandler {
  return async (request, _response, next) => {
    const authorization = request.get("authorization");
    const match = authorization?.match(/^Bearer ([^\s]+)$/i);

    if (!match?.[1]) {
      throw new AppError(401, "ACCESS_TOKEN_REQUIRED", "Bearer access token is required");
    }

    const token = await verifyAccessToken(match[1], secret);
    const session = await authRepository.findActiveSessionByFamilyId(token.sid);

    if (!session || session.userId !== token.userId || session.disabledAt) {
      throw new AppError(401, "SESSION_REVOKED", "Access token session is no longer active");
    }

    request.auth = { userId: token.userId };
    next();
  };
}
