import { Router, type RequestHandler } from "express";

import type { AuthController } from "./auth.controller.js";
import { validate } from "../../middleware/validate.js";
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  updateProfileSchema,
  verifyEmailSchema,
} from "@sparkpilot/shared";
import type { AuthRateLimitFactory } from "../../middleware/rate-limit.js";

export function createAuthRouter(
  controller: AuthController,
  authenticate: RequestHandler,
  createAuthRateLimit: AuthRateLimitFactory,
): Router {
  const router = Router();
  const registerRateLimit = createAuthRateLimit();
  const loginRateLimit = createAuthRateLimit();
  const emailRateLimit = createAuthRateLimit();
  const tokenRateLimit = createAuthRateLimit();
  const passwordRateLimit = createAuthRateLimit();

  router.post(
    "/register",
    registerRateLimit,
    validate({ body: registerSchema }),
    controller.register,
  );
  router.post("/login", loginRateLimit, validate({ body: loginSchema }), controller.login);
  router.get("/me", authenticate, controller.getProfile);
  router.patch(
    "/me",
    authenticate,
    validate({ body: updateProfileSchema }),
    controller.updateProfile,
  );
  router.post(
    "/change-password",
    authenticate,
    passwordRateLimit,
    validate({ body: changePasswordSchema }),
    controller.changePassword,
  );
  router.post("/refresh", controller.refresh);
  router.post("/logout", controller.logout);
  router.post("/logout-all", controller.logoutAll);
  router.post(
    "/forgot-password",
    emailRateLimit,
    validate({ body: forgotPasswordSchema }),
    controller.forgotPassword,
  );
  router.post(
    "/reset-password",
    tokenRateLimit,
    validate({ body: resetPasswordSchema }),
    controller.resetPassword,
  );
  router.post(
    "/verify-email",
    tokenRateLimit,
    validate({ body: verifyEmailSchema }),
    controller.verifyEmail,
  );
  router.post(
    "/resend-verification",
    emailRateLimit,
    validate({ body: resendVerificationSchema }),
    controller.resendVerification,
  );

  return router;
}
