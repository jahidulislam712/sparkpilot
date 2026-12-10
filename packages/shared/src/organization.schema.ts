import { z } from "zod";
import { MemberRole, type MemberRole as MemberRoleType } from "./membership.schema.js";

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
    password: z.string().min(6).max(128),
  })
  .strict();

export type AcceptInvitationWithSignupInput = z.output<typeof acceptInvitationWithSignupSchema>;

export interface PreviewOrganizationInvitationResult {
  organizationName: string;
  email: string;
  accountExists: boolean;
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

export interface AcceptOrganizationInvitationResult {
  organizationId: string;
  role: MemberRoleType;
}
