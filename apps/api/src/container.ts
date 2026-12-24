import {
  createAuthRepository,
  createOrganizationAccessRepository,
  createOrganizationInvitationRepository,
  createOrganizationRepository,
  createOrganizationMembershipRepository,
  createAuditRepository,
  createPlatformAdminRepository,
  createPlatformOrganizationRepository,
  createPlatformUserRepository,
  createPlatformObservabilityRepository,
  createBotRepository,
  type DatabaseClient,
  type AuthSessionRepository,
  type OrganizationAccessRepository,
  type PlatformAdminRepository,
  type PlatformOrganizationRepository,
  type PlatformUserRepository,
  type PlatformObservabilityRepository,
} from "@sparkpilot/db";
import type { Env } from "@sparkpilot/config/env";

import { createAuthService, type AuthService } from "./modules/auth/auth.service.js";
import { buildMailerConfig, createMailer } from "./infrastructure/mailer.js";
import {
  createInvitationService,
  type InvitationService,
} from "./modules/organization/organization-invitation.service.js";
import {
  createOrganizationService,
  type OrganizationService,
} from "./modules/organization/organization.service.js";
import {
  createMembershipService,
  type MembershipService,
} from "./modules/organization/membership.service.js";
import { createAuditService, type AuditService } from "./modules/audit/audit.service.js";
import {
  createAdminOrganizationService,
  type AdminOrganizationService,
} from "./modules/platform/platform-organization.service.js";
import {
  createAdminUserService,
  type AdminUserService,
} from "./modules/platform/platform-user.service.js";
import {
  createAdminObservabilityService,
  createAdminAuditService,
  createAdminJobService,
  type AdminObservabilityService,
  type AdminAuditService,
  type AdminJobService,
} from "./modules/platform/platform-observability.service.js";
import { createBotService, type BotService } from "./modules/bot/bot.service.js";

export interface Services {
  auth: AuthService;
  authRepository: AuthSessionRepository;
  organizationAccessRepository: OrganizationAccessRepository;
  organization: OrganizationService;
  invitation: InvitationService;
  membership: MembershipService;
  audit: AuditService;
  platformAdminRepository: PlatformAdminRepository;
  platformOrganizationRepository: PlatformOrganizationRepository;
  platformUserRepository: PlatformUserRepository;
  adminOrganization: AdminOrganizationService;
  adminUser: AdminUserService;
  platformObservabilityRepository: PlatformObservabilityRepository;
  adminObservability: AdminObservabilityService;
  adminAudit: AdminAuditService;
  adminJob: AdminJobService;
  bot: BotService;
}

export function createServices(
  database: DatabaseClient,
  config: Env,
  overrides: Partial<Services> = {},
): Services {
  const authRepository = createAuthRepository(database);
  const organizationAccessRepository = createOrganizationAccessRepository(database);
  const organizationRepository = createOrganizationRepository(database);
  const organizationInvitationRepository = createOrganizationInvitationRepository(database);
  const organizationMembershipRepository = createOrganizationMembershipRepository(database);
  const auditRepository = createAuditRepository(database);
  const platformAdminRepository = createPlatformAdminRepository(database);
  const platformOrganizationRepository = createPlatformOrganizationRepository(database);
  const platformUserRepository = createPlatformUserRepository(database);
  const platformObservabilityRepository = createPlatformObservabilityRepository(database);
  const botRepository = createBotRepository(database);
  const adminOrganization =
    overrides.adminOrganization ?? createAdminOrganizationService(platformOrganizationRepository);
  const adminUser = overrides.adminUser ?? createAdminUserService(platformUserRepository);
  const adminObservability =
    overrides.adminObservability ??
    createAdminObservabilityService(platformObservabilityRepository);
  const adminAudit =
    overrides.adminAudit ?? createAdminAuditService(platformObservabilityRepository);
  const adminJob = overrides.adminJob ?? createAdminJobService(platformObservabilityRepository);
  const mailer = createMailer(buildMailerConfig(config));

  const auth =
    overrides.auth ??
    createAuthService({
      authRepository,
      mailer,
      accessToken: {
        secret: config.JWT_SECRET,
        ttlMinutes: config.ACCESS_TOKEN_TTL_MINUTES,
      },
      refreshTokenDays: config.REFRESH_TOKEN_DAYS,
      webAppUrl: config.WEB_APP_URL,
    });

  const organization = overrides.organization ?? createOrganizationService(organizationRepository);
  const audit = overrides.audit ?? createAuditService(auditRepository);
  const invitation =
    overrides.invitation ??
    createInvitationService({
      repository: organizationInvitationRepository,
      mailer,
      webAppUrl: config.WEB_APP_URL,
      auth,
      audit,
    });
  const membership =
    overrides.membership ??
    createMembershipService({
      repository: organizationMembershipRepository,
      audit,
    });
  const bot =
    overrides.bot ??
    createBotService({
      repository: botRepository,
      embeddingModel: config.EMBEDDING_PROVIDER,
    });

  return {
    auth,
    authRepository: overrides.authRepository ?? authRepository,
    organization,
    invitation,
    membership,
    audit,
    platformAdminRepository: overrides.platformAdminRepository ?? platformAdminRepository,
    platformOrganizationRepository:
      overrides.platformOrganizationRepository ?? platformOrganizationRepository,
    platformUserRepository: overrides.platformUserRepository ?? platformUserRepository,
    adminOrganization,
    adminUser,
    platformObservabilityRepository:
      overrides.platformObservabilityRepository ?? platformObservabilityRepository,
    adminObservability,
    adminAudit,
    adminJob,
    bot,
    organizationAccessRepository:
      overrides.organizationAccessRepository ?? organizationAccessRepository,
  };
}
