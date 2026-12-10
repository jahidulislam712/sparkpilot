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

export function createAuthRouter(
  controller: AuthController,
  authenticate: RequestHandler,
  authRateLimit: RequestHandler,
): Router {
  const router = Router();

  router.post("/register", validate({ body: registerSchema }), controller.register);
  router.post("/login", validate({ body: loginSchema }), controller.login);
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
    validate({ body: changePasswordSchema }),
    controller.changePassword,
  );
  router.post("/refresh", controller.refresh);
  router.post("/logout", controller.logout);
  router.post("/logout-all", controller.logoutAll);
  router.post(
    "/forgot-password",
    validate({ body: forgotPasswordSchema }),
    controller.forgotPassword,
  );
  router.post("/reset-password", validate({ body: resetPasswordSchema }), controller.resetPassword);
  router.post("/verify-email", validate({ body: verifyEmailSchema }), controller.verifyEmail);
  router.post(
    "/resend-verification",
    authRateLimit,
    validate({ body: resendVerificationSchema }),
    controller.resendVerification,
  );

  return router;
}
