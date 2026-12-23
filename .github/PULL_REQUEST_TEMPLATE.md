## Summary
- Complete Phase 7 dashboard foundation across app shell, auth, organizations, members, platform admin, onboarding, invitations, account settings, and organization settings.
- Add responsive shell, accessibility states, transactional email templates, and marketing site.
- Improve tenant isolation, permission UX, loading/error states, and organization context handling.

## Acceptance criteria
- [x] P7-01 through P7-17 implemented.
- [x] VIEWER cannot access write actions or write URLs.
- [x] Unknown organization renders 404 inside dashboard shell.
- [x] Mobile navigation and accessible UI states work.
- [x] Transactional email templates escape user content and use fragment tokens.
- [x] Tenant query cache remains isolated by organization.

## Tests
- [x] `pnpm lint`
- [x] `pnpm format:check`
- [x] `pnpm check`
- [x] `pnpm test`
- [x] `pnpm test:e2e`
- [x] `pnpm test:unit`
- [x] `pnpm test:integration`
- [x] `pnpm typecheck`
- [x] `pnpm docker:build:api`
- [x] `pnpm docker:build:web`
- [x] `pnpm smoke:api`
- [x] `pnpm scan:api`
- [x] `pnpm scan:web`