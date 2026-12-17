import type { NextFunction, Request, Response } from "express";

import { env } from "@sparkpilot/config/env";
import { AppError } from "../errors/AppError.js";
import { STATUS_CODES } from "node:http";

interface HttpError extends Error {
  status?: number;
  statusCode?: number;
  type?: string;
}

interface Problem {
  status: number;
  code: string;
  detail: string;
  details: unknown;
}

function toProblem(error: unknown): Problem {
  if (error instanceof AppError) {
    return {
      status: error.statusCode,
      code: error.code,
      detail: error.message,
      details: error.details ?? null,
    };
  }

  const httpError = error instanceof Error ? (error as HttpError) : undefined;

  if (httpError?.type === "entity.parse.failed") {
    return {
      status: 400,
      code: "INVALID_JSON",
      detail: "Request body contains invalid JSON",
      details: null,
    };
  }

  if ((httpError?.statusCode ?? httpError?.status) === 413) {
    return {
      status: 413,
      code: "PAYLOAD_TOO_LARGE",
      detail: "Request body exceeds the size limit",
      details: null,
    };
  }

  return {
    status: 500,
    code: "INTERNAL_SERVER_ERROR",
    // Never expose internals in production.
    detail:
      env.NODE_ENV === "production"
        ? "An unexpected error occurred"
        : httpError?.message || "An unexpected error occurred",
    details: null,
  };
}

export function notFound(request: Request, _response: Response, next: NextFunction): void {
  next(new AppError(404, "NOT_FOUND", `Route ${request.method} ${request.path} not found`));
}

export function errorHandler(
  error: unknown,
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  // Headers already sent: let Express close the connection.
  if (response.headersSent) {
    next(error);
    return;
  }

  const problem = toProblem(error);

  // Server-side failures are logged with the full error; clients never see the stack.
  if (problem.status >= 500) {
    request.log.error({ err: error, code: problem.code }, "Request failed");
  }

  const requestId = response.getHeader("X-Request-Id");

  response
    .status(problem.status)
    .type("application/problem+json")
    .json({
      type: "about:blank",
      title: STATUS_CODES[problem.status] ?? "Error",
      status: problem.status,
      detail: problem.detail,
      code: problem.code,
      ...(typeof requestId === "string" ? { requestId } : {}),
      details: problem.details,
    });
}
