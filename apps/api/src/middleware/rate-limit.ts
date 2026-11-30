import { RateLimiterMemory, RateLimiterRes } from "rate-limiter-flexible";
import type { RequestHandler } from "express";

export function createRateLimitMiddleware(points: number, duration: number): RequestHandler {
  const limiter = new RateLimiterMemory({ points, duration });

  return (request, response, next) => {
    const key = request.ip ?? request.socket.remoteAddress;
    if (!key) {
      next(new Error("Cannot determine client IP for rate limiting"));
      return;
    }

    void limiter.consume(key).then(
      (result) => {
        response.setHeader("RateLimit-Limit", points);
        response.setHeader("RateLimit-Remaining", Math.max(0, result.remainingPoints));
        response.setHeader("RateLimit-Reset", Math.ceil(result.msBeforeNext / 1000));
        next();
      },
      (error: unknown) => {
        if (!(error instanceof RateLimiterRes)) {
          next(error);
          return;
        }

        const retryAfter = Math.max(1, Math.ceil(error.msBeforeNext / 1000));
        response.setHeader("RateLimit-Limit", points);
        response.setHeader("RateLimit-Remaining", 0);
        response.setHeader("RateLimit-Reset", retryAfter);
        response.setHeader("Retry-After", retryAfter);
        response.status(429).json({
          error: {
            code: "RATE_LIMIT_EXCEEDED",
            message: "Too many requests",
            details: null,
          },
        });
      },
    );
  };
}
