import { z } from "zod";
import type { JsonValue } from "./audit.schema.js";

export const botParamsSchema = z
  .object({
    orgId: z.string().trim().min(1).max(128),
    botId: z.string().trim().min(1).max(128),
  })
  .loose();

export type BotParams = z.output<typeof botParamsSchema>;

export const botCollectionParamsSchema = z
  .object({
    orgId: z.string().trim().min(1).max(128),
  })
  .loose();

export type BotCollectionParams = z.output<typeof botCollectionParamsSchema>;

const hostnameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(253)
  .refine(
    (value) =>
      !value.includes("*") &&
      !value.includes("/") &&
      !value.includes(":") &&
      !value.includes("?") &&
      !value.includes("#") &&
      value
        .split(".")
        .every(
          (label) =>
            label.length >= 1 &&
            label.length <= 63 &&
            /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label),
        ),
    "Must be a valid bare hostname",
  );

export const botThemeSchema = z.record(z.string(), z.unknown());

const botFields = {
  name: z.string().trim().min(1).max(120),
  allowedDomains: z.array(hostnameSchema).max(50).default([]),
  systemPrompt: z.string().trim().max(10000).default(""),
  welcomeMessage: z.string().trim().max(1000).default("Hi! How can I help?"),
  theme: botThemeSchema.default({}),
  enabledTools: z.array(z.string().trim().min(1).max(100)).max(50).default([]),
  isActive: z.boolean().default(true),
  handoffEnabled: z.boolean().default(true),
};

export const createBotSchema = z.object(botFields).strict();

export type CreateBotInput = z.output<typeof createBotSchema>;

export const updateBotSchema = z
  .object({
    name: botFields.name.optional(),
    allowedDomains: z.array(hostnameSchema).max(50).optional(),
    systemPrompt: z.string().trim().max(10000).optional(),
    welcomeMessage: z.string().trim().max(1000).optional(),
    theme: botThemeSchema.optional(),
    enabledTools: z.array(z.string().trim().min(1).max(100)).max(50).optional(),
    isActive: z.boolean().optional(),
    handoffEnabled: z.boolean().optional(),
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, {
    message: "At least one bot field must be provided",
  });

export type UpdateBotInput = z.output<typeof updateBotSchema>;

export interface BotResource {
  id: string;
  organizationId: string;
  name: string;
  publicKey: string;
  systemPrompt: string;
  welcomeMessage: string;
  theme: Record<string, JsonValue>;
  allowedDomains: readonly string[];
  enabledTools: readonly string[];
  embeddingModel: string;
  isActive: boolean;
  handoffEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}
