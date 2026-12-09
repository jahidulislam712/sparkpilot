Read AGENTS.md first. Implement exactly one chunk: separate account registration from organization creation.

## Goal
Registering creates only a user. A user gets an organization through `POST /api/v1/organizations`, not as a side effect of `register`. This is needed so invited users don't get an empty organization they never asked for.

## Current behavior (verify it in the code before changing anything)
- `registerSchema` (packages/shared) requires `organizationName`.
- `authRepository.register` (packages/db/src/auth/auth.repository.ts) inserts User + Organization + Membership(role OWNER) in one transaction.
- `auth.service.ts` builds the organization slug (`organizationSlug`) and passes `organizationName` and `organizationSlug` to the repository.
- `POST /api/v1/organizations` already exists (authenticated, no organization context) and calls `organization.controller.create`.

## Required changes

1. All files related to organization must be in api/src/modules/organization/ except shared/db. (organization-invitation/invitation.service.ts to organization/organization.service.ts)
2. packages/shared: remove `organizationName` from `registerSchema` and `RegisterInput`. Keep email normalization (trim, lowercase). Update any shared test.
2. packages/db (auth repository): `register` inserts only the User, and returns `{ user: { id, email, name } }`. Update `RegisterAccountInput` and `RegisteredAccount`. Keep `DuplicateEmailError` behavior unchanged.
3. apps/api (auth service): remove organization slug generation and the organization fields from `register`. Keep password hashing and the 409 mapping.
4. Organization creation: before changing it, read how `organization.service.create` and its repository method work today.
   - It must create Organization + Membership(OWNER) atomically in ONE repository transaction (same pattern the old `register` used). If it does not, move that logic here.
   - Slug generation (normalize, lowercase, strip diacritics, 40 chars, random suffix) moves into the organization module. Move or copy its unit tests; keep the same behavior.
   - Do not change who may call this endpoint or any other auth rule.
5. Controllers/routes: the register response status stays 201 with body `{ user }`. No tokens, no organization.
6. Callers: search the whole repo (apps/web, tests, docs, seeds, scripts) for `organizationName`, `organizationSlug`, and the register response shape, and update them. Do not add features to apps/web.
7. Verify these existing flows still work, with tests: login for a user with zero memberships; `/me`; email verification; organization invitation accept (it must still work for a user who has no organization).

## Rules to respect (from AGENTS.md)
- Services never import DatabaseClient; repositories hold transactions and domain errors.
- Zod schemas live in packages/shared; map responses explicitly, never return database rows.
- Relative imports use `.js`; between packages use `@sparkpilot/*`.
- No `any`, no `console.log`, no new dependencies.

## Tests (same change)
- Unit: auth service `register` with a fake repository (success; duplicate email -> 409 EMAIL_ALREADY_REGISTERED). Organization slug unit tests.
- HTTP (createApp with fake services/guards): `POST /auth/register` valid body -> 201 `{ user }`; body containing `organizationName` is rejected or ignored according to the schema's strictness, and a test documents which one; invalid body -> 400.
- Integration (real Postgres): register creates exactly one User and zero Organization and zero Membership rows; `POST /organizations` for that user creates Organization + OWNER Membership atomically; two organizations with the same name get different slugs.
- Tenant isolation: confirm the existing tests for organization endpoints still pass; add none unless an endpoint changed.

## Docs
- Update docs/api.md for register (request and response) and organization creation.
- Add 2-3 lines to docs/devlog.md.
- Update the `register` description in AGENTS.md if it mentions organization creation.

## Out of scope
- Do not build "accept invitation with signup", invitation preview, or any web UI.
- Do not change token, cookie or session behavior.
- Do not change invitation tables or logic beyond what compilation requires.

## Done when
`pnpm check` passes (lint, typecheck, test, build) with Docker running, and no unrelated files changed.

## Git and report
Do not create branches, commit, or push. Leave changes uncommitted. At the end report: files changed, how you tested, acceptance criteria as ✅/❌ (include the 7 required changes above), any assumption you had to make, and a suggested Conventional Commit message (this is a breaking API change: use `feat(auth)!:` or `refactor(auth)!:`).