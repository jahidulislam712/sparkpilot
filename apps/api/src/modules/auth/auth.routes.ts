import { Router } from "express";
// import { loginSchema, registerSchema } from "@sparkpilot/shared";

import type { AuthController } from "./auth.controller.js";
import { validate } from "../../middleware/validate.js";
import { loginSchema, registerSchema, verifyEmailSchema } from "@sparkpilot/shared";

export function createAuthRouter(controller: AuthController): Router {
  const router = Router();

  router.post("/register", validate({ body: registerSchema }), controller.register);
  router.post("/login", validate({ body: loginSchema }), controller.login);
  router.post("/refresh", controller.refresh);
  router.post("/verify-email", validate({ body: verifyEmailSchema }), controller.verifyEmail);

  return router;
}
