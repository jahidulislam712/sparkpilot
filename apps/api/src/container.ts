import {
  createAuthRepository,
  createOrganizationAccessRepository,
  createOrganizationInvitationRepository,
  createOrganizationRepository,
  createOrganizationMembershipRepository,
  type DatabaseClient,
  type OrganizationAccessRepository,
} from "@sparkpilot/db";
import type { Env } from "@sparkpilot/config/env";

import { createAuthService, type AuthService } from "./modules/auth/auth.service.js";
import { createMailer } from "./infrastructure/mailer.js";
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

export interface Services {
  auth: AuthService;
  organizationAccessRepository: OrganizationAccessRepository;
  organization: OrganizationService;
  invitation: InvitationService;
  membership: MembershipService;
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
  const mailer = createMailer(
    config.EMAIL_MODE === "console"
      ? { mode: "console" }
      : {
          mode: "smtp",
          host: config.SMTP_HOST ?? "127.0.0.1",
          port: config.SMTP_PORT ?? config.MAILPIT_SMTP_PORT,
          secure: config.SMTP_SECURE,
          from: config.SMTP_FROM ?? "no-reply@sparkpilot.local",
          ...(config.SMTP_USER && config.SMTP_PASS
            ? { user: config.SMTP_USER, pass: config.SMTP_PASS }
            : {}),
        },
  );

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
  const invitation =
    overrides.invitation ??
    createInvitationService({
      repository: organizationInvitationRepository,
      mailer,
      webAppUrl: config.WEB_APP_URL,
      auth,
    });
  const membership =
    overrides.membership ?? createMembershipService(organizationMembershipRepository);

  return {
    auth,
    organization,
    invitation,
    membership,
    organizationAccessRepository:
      overrides.organizationAccessRepository ?? organizationAccessRepository,
  };
}
