import { randomBytes } from "node:crypto";

import {
  DuplicateOrganizationSlugError,
  OrganizationLimitReachedError,
  type OrganizationRepository,
} from "@sparkpilot/db";
import type {
  CreateOrganizationInput,
  DeletedOrganizationListResult,
  OrganizationMembershipResource,
  OrganizationResource,
  UpdateOrganizationInput,
} from "@sparkpilot/shared";

import { AppError } from "../../errors/AppError.js";

export interface OrganizationListResult {
  data: OrganizationMembershipResource[];
  meta: { total: number };
}

export interface OrganizationService {
  create(userId: string, input: CreateOrganizationInput): Promise<OrganizationResource>;
  listMine(userId: string): Promise<OrganizationListResult>;
  get(organizationId: string): Promise<OrganizationResource>;
  update(organizationId: string, input: UpdateOrganizationInput): Promise<OrganizationResource>;
  delete(organizationId: string, actorId: string): Promise<void>;
  restore(organizationId: string, actorId: string): Promise<OrganizationResource>;
  leave(organizationId: string, userId: string): Promise<void>;
  listDeletedMine(ownerId: string): Promise<DeletedOrganizationListResult>;
}

const MAX_BASE_LENGTH = 40;
const MAX_SLUG_ATTEMPTS = 5;
const RESERVED_SLUGS = new Set([
  "admin",
  "api",
  "app",
  "dashboard",
  "login",
  "register",
  "settings",
  "support",
  "www",
]);

export function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, MAX_BASE_LENGTH)
    .replace(/^-+|-+$/g, "");
}

export function organizationSlug(name: string): string {
  const base = slugify(name) || "organization";
  return RESERVED_SLUGS.has(base) ? `${base}-org` : base;
}

export function createOrganizationService(repository: OrganizationRepository): OrganizationService {
  return {
    async create(userId, input) {
      const baseSlug = organizationSlug(input.name);
      for (let attempt = 0; ; attempt += 1) {
        const slug = attempt === 0 ? baseSlug : `${baseSlug}-${randomBytes(4).toString("hex")}`;
        try {
          return await repository.createOrganization({ userId, name: input.name, slug });
        } catch (error) {
          if (error instanceof OrganizationLimitReachedError) {
            throw new AppError(
              409,
              "ORGANIZATION_LIMIT_REACHED",
              "You can create up to 5 organizations",
            );
          }
          if (error instanceof DuplicateOrganizationSlugError) {
            if (attempt + 1 < MAX_SLUG_ATTEMPTS) {
              continue;
            }
            throw new AppError(
              409,
              "ORGANIZATION_SLUG_TAKEN",
              "Organization slug is already in use",
            );
          }
          throw error;
        }
      }
    },

    async listMine(userId) {
      const data = await repository.listOrganizationsForUser(userId);
      return { data, meta: { total: data.length } };
    },

    async get(organizationId) {
      const organization = await repository.findActiveOrganization(organizationId);
      if (!organization) {
        throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found");
      }
      return organization;
    },

    async update(organizationId, input) {
      try {
        const organization = await repository.updateOrganization(organizationId, input);
        if (!organization) {
          throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found");
        }
        return organization;
      } catch (error) {
        if (error instanceof DuplicateOrganizationSlugError) {
          throw new AppError(409, "ORGANIZATION_SLUG_TAKEN", "Organization slug is already in use");
        }
        throw error;
      }
    },

    async delete(organizationId, actorId) {
      const result = await repository.softDeleteOrganization(organizationId, actorId);
      if (result === "not_found") {
        throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found");
      }
      if (result === "not_owner") {
        throw new AppError(
          403,
          "ORGANIZATION_DELETE_FORBIDDEN",
          "Only an owner can delete this organization",
        );
      }
    },

    async restore(organizationId, actorId) {
      const result = await repository.restoreOrganizationByOwner(organizationId, actorId);
      if (result === "not_found") {
        throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found");
      }
      if (result === "not_owner") {
        throw new AppError(
          403,
          "ORGANIZATION_RESTORE_FORBIDDEN",
          "Only an owner can restore this organization",
        );
      }
      if (result === "expired") {
        throw new AppError(
          410,
          "ORGANIZATION_RESTORE_WINDOW_EXPIRED",
          "The organization restore window has expired",
        );
      }
      const organization = await repository.findActiveOrganization(organizationId);
      if (!organization) {
        throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found");
      }
      return organization;
    },

    async leave(organizationId, userId) {
      const result = await repository.leaveOrganization(organizationId, userId);
      if (result === "not_member") {
        throw new AppError(404, "MEMBER_NOT_FOUND", "Organization membership not found");
      }
      if (result === "last_owner") {
        throw new AppError(
          409,
          "LAST_OWNER_REQUIRED",
          "Transfer ownership before leaving this organization",
        );
      }
    },

    async listDeletedMine(ownerId) {
      return repository.listDeletedOrganizationsForOwner(ownerId);
    },
  };
}
