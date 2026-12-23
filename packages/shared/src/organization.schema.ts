import { z } from "zod";
import { PASSWORD_MIN_LENGTH } from "./auth.schema.js";
import { MemberRole, type MemberRole as MemberRoleType } from "./membership.schema.js";
import { paginationSchema, type PaginatedResult } from "./pagination.js";

export const OrgStatus = {
  ACTIVE: "ACTIVE",
  SUSPENDED: "SUSPENDED",
} as const;

export type OrgStatus = (typeof OrgStatus)[keyof typeof OrgStatus];

export const PlanKey = {
  FREE: "FREE",
  PRO: "PRO",
  BUSINESS: "BUSINESS",
} as const;

export type PlanKey = (typeof PlanKey)[keyof typeof PlanKey];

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
  role: MemberRoleType;
}

export interface DeletedOrganizationResource extends OrganizationResource {
  deletedAt: string;
  purgeAfter: string;
}

export interface DeletedOrganizationListResult {
  data: DeletedOrganizationResource[];
  meta: { total: number };
}

export const adminOrganizationParamsSchema = z
  .object({
    id: z.string().trim().min(1).max(128),
  })
  .loose();

export type AdminOrganizationParams = z.output<typeof adminOrganizationParamsSchema>;

export const adminOrganizationQuerySchema = paginationSchema.extend({
  status: z.enum([OrgStatus.ACTIVE, OrgStatus.SUSPENDED]).optional(),
});

export type AdminOrganizationQuery = z.output<typeof adminOrganizationQuerySchema>;

export const adminOrganizationPurgeSchema = z
  .object({
    confirmation: z.literal("PURGE"),
  })
  .strict();

export type AdminOrganizationPurgeInput = z.output<typeof adminOrganizationPurgeSchema>;

export interface AdminOrganizationResource {
  id: string;
  name: string;
  slug: string;
  status: OrgStatus;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface AdminOrganizationMemberResource {
  userId: string;
  email: string;
  name: string;
  role: MemberRoleType;
  joinedAt: string;
}

export interface AdminOrganizationPlanResource {
  plan: PlanKey;
  status: string;
  cancelAtPeriodEnd: boolean;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  trialEnd: string | null;
  canceledAt: string | null;
  endedAt: string | null;
}

export interface AdminOrganizationUsageResource {
  metric: string;
  count: string;
  periodStart: string;
}

export interface AdminOrganizationDetailResource extends AdminOrganizationResource {
  members: AdminOrganizationMemberResource[];
  plan: AdminOrganizationPlanResource | null;
  usage: AdminOrganizationUsageResource[];
  jobsCount: number;
}

export type AdminOrganizationListResult = PaginatedResult<AdminOrganizationResource>;

export const createOrganizationInvitationSchema = z
  .object({
    email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
    role: z.enum([MemberRole.ADMIN, MemberRole.AGENT, MemberRole.VIEWER]),
  })
  .strict();

export type CreateOrganizationInvitationInput = z.output<typeof createOrganizationInvitationSchema>;

export const acceptOrganizationInvitationSchema = z
  .object({
    token: z.string().trim().min(1).max(256),
  })
  .strict();

export type AcceptOrganizationInvitationInput = z.output<typeof acceptOrganizationInvitationSchema>;

export const previewOrganizationInvitationSchema = z
  .object({
    token: z.string().trim().min(1).max(256),
  })
  .strict();

export type PreviewOrganizationInvitationInput = z.output<
  typeof previewOrganizationInvitationSchema
>;

export const acceptInvitationWithSignupSchema = z
  .object({
    token: z.string().trim().min(1).max(256),
    name: z.string().trim().min(1).max(100),
    password: z.string().min(PASSWORD_MIN_LENGTH).max(128),
  })
  .strict();

export type AcceptInvitationWithSignupInput = z.output<typeof acceptInvitationWithSignupSchema>;

export interface PreviewOrganizationInvitationResult {
  organizationName: string;
  email: string;
  accountExists: boolean;
  role: MemberRoleType;
}

export interface AcceptInvitationWithSignupResult extends AcceptOrganizationInvitationResult {
  user: { id: string; email: string; name: string };
  accessToken: string;
  tokenType: "Bearer";
  expiresIn: number;
  refreshToken: string;
  refreshTokenMaxAge: number;
}

export interface AcceptInvitationWithSignupAccountResult extends AcceptOrganizationInvitationResult {
  user: { id: string; email: string; name: string };
}

export const organizationInvitationParamsSchema = z
  .object({
    orgId: z.string().trim().min(1).max(128),
    invitationId: z.string().trim().min(1).max(128),
  })
  .loose();

export type OrganizationInvitationParams = z.output<typeof organizationInvitationParamsSchema>;

export interface OrganizationInvitationResource {
  id: string;
  email: string;
  role: MemberRoleType;
  expiresAt: string;
  createdAt: string;
}

export interface PendingOrganizationInvitationResource {
  id: string;
  organizationId: string;
  organizationName: string;
  role: MemberRoleType;
  expiresAt: string;
  createdAt: string;
}

export const organizationInvitationIdParamsSchema = z
  .object({
    invitationId: z.string().trim().min(1).max(128),
  })
  .loose();

export type OrganizationInvitationIdParams = z.output<typeof organizationInvitationIdParamsSchema>;

export interface AcceptOrganizationInvitationResult {
  organizationId: string;
  role: MemberRoleType;
}
