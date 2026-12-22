import { z } from "zod";

import { type PlatformRole as PlatformRoleType } from "./auth.schema.js";
import { paginationSchema, type PaginatedResult } from "./pagination.js";

export const adminUserParamsSchema = z
  .object({
    id: z.string().trim().min(1).max(128),
  })
  .loose();

export type AdminUserParams = z.output<typeof adminUserParamsSchema>;

export const adminUserQuerySchema = paginationSchema.extend({
  status: z.enum(["enabled", "disabled"]).optional(),
});

export type AdminUserQuery = z.output<typeof adminUserQuerySchema>;

export interface AdminUserResource {
  id: string;
  email: string;
  name: string;
  platformRole: PlatformRoleType;
  emailVerifiedAt: string | null;
  disabledAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type AdminUserListResult = PaginatedResult<AdminUserResource>;
