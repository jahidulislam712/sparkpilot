import { z } from "zod";

const envSchema = z.object({
  SUPPORT_EMAIL: z.email().default("support@sparkpilot.local"),
});

const result = envSchema.safeParse({
  SUPPORT_EMAIL: process.env.SUPPORT_EMAIL,
});

if (!result.success) {
  const details = result.error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join("\n");
  throw new Error(`Invalid environment configuration:\n${details}`);
}

export const env = result.data;
