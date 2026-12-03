import { createAuthRepository, type DatabaseClient } from "@sparkpilot/db";

import { createAuthService, type AuthService } from "./modules/auth/auth.service.js";

// import {
//   createBillingService,
//   type BillingService,
// } from "./modules/billing/billing.service.js";

// import {
//   createConversationService,
//   type ConversationService,
// } from "./modules/conversation/conversation.service.js";

export interface Services {
  auth: AuthService;
  // billing: BillingService;
  // conversations: ConversationService;
}

export function createServices(
  database: DatabaseClient,
  overrides: Partial<Services> = {},
): Services {
  // const billing = overrides.billing ?? createBillingService(database);

  const authRepository = createAuthRepository(database);
  const auth = overrides.auth ?? createAuthService({ authRepository: authRepository });

  // const conversations = overrides.conversations ?? createConversationService({ database, billing });

  return {
    auth,
    // billing,
    // conversations,
  };
}
