import { randomUUID } from "node:crypto";

import cookieParser from "cookie-parser";
import cors, { type CorsOptions } from "cors";
import express, { type Express, type RequestHandler } from "express";
import helmet from "helmet";
import pino from "pino";
import pinoHttp from "pino-http";

import { env, type Env } from "@sparkpilot/config/env";
import { checkDatabase, createDatabaseClient, type DatabaseClient } from "@sparkpilot/db";

import { createApiRouter } from "./routes/index.js";
import { AppError } from "./errors/AppError.js";
import { errorHandler, notFound } from "./middleware/error.js";
import { createRateLimitMiddleware } from "./middleware/rate-limit.js";
import { createServices, type Services } from "./container.js";
import { createGuards, type Guards } from "./middleware/guards.js";

// -----------------------------------------------------------------------------
// Application dependencies
// -----------------------------------------------------------------------------
interface AppDependencies {
  database?: DatabaseClient;
  databaseCheck?: (database: DatabaseClient) => Promise<void>;
  services?: Partial<Services>;
  guards?: Partial<Guards>;
}

// -----------------------------------------------------------------------------
// Middleware helpers
// -----------------------------------------------------------------------------

function parseCorsOrigins(value: string): Set<string> {
  return new Set(
    value
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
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

// -----------------------------------------------------------------------------
// Application factory
// -----------------------------------------------------------------------------

export function createApp(
  overrides: Partial<Env> = {},
  configure?: (app: Express) => void,
  dependencies: AppDependencies = {},
): Express {
  // Resolve application configuration and infrastructure dependencies.
  const config = { ...env, ...overrides };

  const database = dependencies.database ?? createDatabaseClient(config.DATABASE_URL);

  const databaseCheck = dependencies.databaseCheck ?? checkDatabase;

  // Initialize application utilities.
  const app = express();

  const isDevelopment = config.NODE_ENV === "development";

  const logger = pino({
    name: "sparkpilot-api",
    level: config.NODE_ENV === "test" ? "silent" : config.LOG_LEVEL,
    ...(isDevelopment && {
      transport: {
        target: "pino-pretty",
        options: {
          colorise: true,
          translateTime: "SYS:yyyy-mm-dd HH:MM:ss",
          ignore: "pid,hostname",
        },
      },
    }),
  });

  const corsOrigins = parseCorsOrigins(config.CORS_ORIGINS);

  // ---------------------------------------------------------------------------
  // Security and request processing middleware
  // ---------------------------------------------------------------------------

  app.disable("x-powered-by");
  app.set("trust proxy", config.TRUST_PROXY_HOPS);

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

  app.get("/health/live", (_request, response) => {
    response.status(200).json({ status: "ok" });
  });

  app.get("/health/ready", async (_request, response, next) => {
    try {
      await databaseCheck(database);

      response.status(200).json({
        status: "ok",
        database: "ready",
      });
    } catch {
      next(new AppError(503, "DATABASE_UNAVAILABLE", "Database is unavailable"));
    }
  });

  // Create rate-limit factory once.
  const globalRateLimit = createRateLimitMiddleware(
    config.RATE_LIMIT_POINTS,
    config.RATE_LIMIT_DURATION_SECONDS,
  );

  const createAuthRateLimit = () =>
    createRateLimitMiddleware(
      config.AUTH_RATE_LIMIT_POINTS,
      config.AUTH_RATE_LIMIT_DURATION_SECONDS,
    );
  const invitationRateLimit = createAuthRateLimit();
  const organizationCreateRateLimit = createAuthRateLimit();

  // Apply global rate limiting.
  app.use(globalRateLimit);

  // Parse incoming request bodies and cookies.
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser(config.JWT_SECRET));

  // ---------------------------------------------------------------------------
  // Register API modules
  // ---------------------------------------------------------------------------
  // Create application services once.
  const services = createServices(database, config, dependencies.services);

  const guards = createGuards(
    {
      jwtSecret: config.JWT_SECRET,
      services,
      createAuthRateLimit,
      invitationRateLimit,
      createOrganizationRateLimit: organizationCreateRateLimit,
    },
    dependencies.guards,
  );

  // Register API modules.
  app.use("/api/v1", createApiRouter(services, guards));

  // ---------------------------------------------------------------------------
  // Custom application configuration
  // ---------------------------------------------------------------------------

  configure?.(app);

  // ---------------------------------------------------------------------------
  // Error handling
  // ---------------------------------------------------------------------------

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
