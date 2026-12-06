import { z } from "zod";
import type { MemberRole } from "./membership.schema.js";

export const organizationParamsSchema = z
  .object({
    orgId: z.string().trim().min(1).max(128),
  })
  .loose();

export type OrganizationParams = z.output<typeof organizationParamsSchema>;

const organizationSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2)
  .max(63)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

export const createOrganizationSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    slug: organizationSlugSchema,
  })
  .strict();

export type CreateOrganizationInput = z.output<typeof createOrganizationSchema>;

export const updateOrganizationSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    slug: organizationSlugSchema.optional(),
  })
  .strict()
  .refine((input) => input.name !== undefined || input.slug !== undefined, {
    message: "At least one organization field must be provided",
  });

export type UpdateOrganizationInput = z.output<typeof updateOrganizationSchema>;

export interface OrganizationResource {
  id: string;
  name: string;
  slug: string;
}

export interface OrganizationMembershipResource extends OrganizationResource {
  role: MemberRole;
}
