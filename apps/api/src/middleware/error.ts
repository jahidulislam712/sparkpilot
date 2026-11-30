import type { NextFunction, Request, Response } from "express";

import { env } from "@sparkpilot/config/env";
import { AppError } from "../errors/AppError.js";

interface HttpError extends Error {
  status?: number;
  statusCode?: number;
  type?: string;
}

export function notFound(request: Request, _response: Response, next: NextFunction): void {
  next(new AppError(404, "NOT_FOUND", `Route ${request.method} ${request.path} not found`));
}

export function errorHandler(
  error: unknown,
  _request: Request,
  response: Response,
  _next: NextFunction,
): void {
  void _next;

  if (error instanceof AppError) {
    response.status(error.statusCode).json({
      error: {
        code: error.code,
        message: error.message,
        details: error.details ?? null,
      },
    });
    return;
  }

  const httpError = error as HttpError;
  const statusCode =
    httpError.statusCode ??
    httpError.status ??
    (httpError.type === "entity.parse.failed" ? 400 : 500);

  if (httpError.type === "entity.parse.failed") {
    response.status(400).json({
      error: {
        code: "INVALID_JSON",
        message: "Request body contains invalid JSON",
        details: null,
      },
    });
    return;
  }

  if (statusCode === 413) {
    response.status(413).json({
      error: {
        code: "PAYLOAD_TOO_LARGE",
        message: "Request body exceeds the size limit",
        details: null,
      },
    });
    return;
  }

  if (env.NODE_ENV === "production") {
    response.status(500).json({
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "An unexpected error occurred",
        details: null,
      },
    });
    return;
  }

  response.status(500).json({
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: httpError.message || "An unexpected error occurred",
      details: null,
    },
  });
}
