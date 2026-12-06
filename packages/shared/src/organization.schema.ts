import { z } from "zod";

export const organizationParamsSchema = z
  .object({
    orgId: z.string().trim().min(1).max(128),
  })
  .loose();

export type OrganizationParams = z.output<typeof organizationParamsSchema>;
