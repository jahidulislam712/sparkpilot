import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { ZodType } from "zod";

import { AppError } from "../errors/AppError.js";
import type { ValidatedRequestData } from "../types/express.js";

interface ValidationSchemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

function fieldErrors(error: unknown): unknown {
  if (
    typeof error === "object" &&
    error !== null &&
    "issues" in error &&
    Array.isArray(error.issues)
  ) {
    return error.issues.map((issue) => {
      const zodIssue = issue as { path?: PropertyKey[]; message?: string };
      return {
        field: (zodIssue.path ?? []).map(String).join(".") || "(root)",
        message: zodIssue.message ?? "Invalid value",
      };
    });
  }

  return undefined;
}

export function validate(schemas: ValidationSchemas): RequestHandler {
  return (request: Request, _response: Response, next: NextFunction) => {
    const validated: ValidatedRequestData = { ...request.validated };

    for (const [source, schema] of Object.entries(schemas)) {
      if (!schema) {
        continue;
      }

      const input =
        source === "body" ? request.body : source === "query" ? request.query : request.params;
      const result = schema.safeParse(input);

      if (!result.success) {
        next(
          new AppError(
            400,
            "VALIDATION_ERROR",
            "Request validation failed",
            fieldErrors(result.error),
          ),
        );
        return;
      }

      if (source === "body") {
        request.body = result.data;
      }
      validated[source as keyof ValidatedRequestData] = result.data;
    }

    request.validated = validated;
    next();
  };
}

export function getValidatedBody<T>(request: Request): T {
  const body = request.validated?.body;
  if (body === undefined) {
    throw new Error("Validated request body is missing");
  }
  return body as T;
}

export function getValidatedParams<T>(request: Request): T {
  const params = request.validated?.params;
  if (params === undefined) {
    throw new Error("Validated request params are missing");
  }
  return params as T;
}

export function getValidatedQuery<T>(request: Request): T {
  const query = request.validated?.query;
  if (query === undefined) {
    throw new Error("Validated request query is missing");
  }
  return query as T;
}
