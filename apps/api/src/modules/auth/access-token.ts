import { errors, jwtVerify, SignJWT } from "jose";

import { AppError } from "../../errors/AppError.js";

const ACCESS_TOKEN_ISSUER = "sparkpilot-api";
const ACCESS_TOKEN_AUDIENCE = "sparkpilot-api";
const ACCESS_TOKEN_ALGORITHM = "HS256";

export interface AccessTokenConfig {
  secret: string | undefined;
  ttlMinutes: number;
}

export interface AccessToken {
  token: string;
  expiresIn: number;
}

export interface VerifiedAccessToken {
  userId: string;
  sid: string;
}

function getSigningKey(secret: string | undefined): Uint8Array {
  const key = new TextEncoder().encode(secret ?? "");
  if (key.byteLength < 32) {
    throw new AppError(
      500,
      "JWT_CONFIGURATION_ERROR",
      "Access token signing key must contain at least 32 bytes",
    );
  }
  return key;
}

export async function createAccessToken(
  userId: string,
  sid: string,
  config: AccessTokenConfig,
): Promise<AccessToken> {
  const token = await new SignJWT({ sid })
    .setProtectedHeader({ alg: ACCESS_TOKEN_ALGORITHM, typ: "JWT" })
    .setIssuer(ACCESS_TOKEN_ISSUER)
    .setAudience(ACCESS_TOKEN_AUDIENCE)
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${config.ttlMinutes}m`)
    .sign(getSigningKey(config.secret));

  return { token, expiresIn: config.ttlMinutes * 60 };
}

export async function verifyAccessToken(
  token: string,
  secret: string | undefined,
): Promise<VerifiedAccessToken> {
  try {
    const { payload } = await jwtVerify(token, getSigningKey(secret), {
      algorithms: [ACCESS_TOKEN_ALGORITHM],
      issuer: ACCESS_TOKEN_ISSUER,
      audience: ACCESS_TOKEN_AUDIENCE,
    });

    if (!payload.sub || typeof payload.sid !== "string" || payload.sid.length === 0) {
      throw new AppError(401, "INVALID_ACCESS_TOKEN", "Access token is invalid");
    }

    return { userId: payload.sub, sid: payload.sid };
  } catch (error) {
    if (error instanceof errors.JOSEError) {
      throw new AppError(401, "INVALID_ACCESS_TOKEN", "Access token is invalid or expired");
    }
    throw error;
  }
}
