import { randomUUID } from "node:crypto";

import cookieParser from "cookie-parser";
import cors, { type CorsOptions } from "cors";
import express, { type Express, type RequestHandler } from "express";
import helmet from "helmet";
import pino from "pino";
import pinoHttp from "pino-http";

import { env, type Env } from "@sparkpilot/config/env";
import { errorHandler, notFound } from "./middleware/error.js";

function parseCorsOrigins(value: string): Set<string> {
  return new Set(
    value
      .split(",")
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0),
  );
}

function createRequestIdMiddleware(): RequestHandler {
  return (request, response, next) => {
    const header = request.headers["x-request-id"];
    const candidate = Array.isArray(header) ? header[0] : header;
    const requestId =
      candidate && /^[\x21-\x7e]{1,128}$/.test(candidate) ? candidate : randomUUID();

    request.headers["x-request-id"] = requestId;
    response.setHeader("X-Request-Id", requestId);
    next();
  };
}

export function createApp(
  overrides: Partial<Env> = {},
  configure?: (app: Express) => void,
): Express {
  const config = { ...env, ...overrides };
  const app = express();
  const logger = pino({
    name: "sparkpilot-api",
    level: config.NODE_ENV === "test" ? "silent" : config.LOG_LEVEL,
  });
  const corsOrigins = parseCorsOrigins(config.CORS_ORIGINS);

  app.disable("x-powered-by");
  app.use(createRequestIdMiddleware());
  app.use(
    pinoHttp({
      logger,
      genReqId: (request) => {
        const header = request.headers["x-request-id"];
        return Array.isArray(header) ? (header[0] ?? randomUUID()) : (header ?? randomUUID());
      },
    }),
  );
  app.use(helmet());
  app.use(
    cors({
      credentials: true,
      origin: (origin, callback) => {
        if (!origin || corsOrigins.has(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
    } satisfies CorsOptions),
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser(config.JWT_SECRET));

  app.get("/health/live", (_request, response) => {
    response.status(200).json({ status: "ok" });
  });

  configure?.(app);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
