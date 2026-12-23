import { config as loadDotenv } from "dotenv";
import path from "node:path";
import { z } from "zod";

import { supportEmailSchema } from "./support-email.js";

loadDotenv({
  path: path.resolve(process.cwd(), "../../.env"),
});

const webEnvSchema = z.object({
  SUPPORT_EMAIL: supportEmailSchema,
});

export function getWebEnv() {
  const result = webEnvSchema.safeParse(process.env);

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${details}`);
  }

  return result.data;
}
