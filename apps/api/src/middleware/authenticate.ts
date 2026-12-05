import type { RequestHandler } from "express";

import { AppError } from "../errors/AppError.js";
import { verifyAccessToken } from "../modules/auth/access-token.js";

export interface AuthContext {
  userId: string;
}

export function createAuthenticate(secret: string | undefined): RequestHandler {
  return async (request, _response, next) => {
    const authorization = request.get("authorization");
    const match = authorization?.match(/^Bearer ([^\s]+)$/i);

    if (!match?.[1]) {
      throw new AppError(401, "ACCESS_TOKEN_REQUIRED", "Bearer access token is required");
    }

    request.auth = await verifyAccessToken(match[1], secret);
    next();
  };
}
