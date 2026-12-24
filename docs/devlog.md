# Development log

## P8-03: Bot settings and install snippet

- Added bot settings route with live appearance preview, allowed-domain editing, and install snippet tabs.
- Linked bot rows to settings and added web coverage for preview and snippet rendering.

## P8-02: Bots list UI

- Added a tenant-aware bots table with create, delete, active status toggles, and optimistic rollback.
- Added bot API helpers and focused web coverage for bot operations and permission actions.

## P8-01: Bots API

- Added tenant bot CRUD with generated public keys, hostname validation, embedding provider, and soft delete.
- Added bot service, HTTP isolation, and schema validation tests.

## Resend mail delivery

- Added Resend email mode with sender and API-key validation plus safe 10-second delivery failures.
- Mail delivery failures preserve registration, verification, reset, and invitation success responses.

## Web image configuration

- Moved dashboard environment validation and tests into the web app.
- Restricted web imports of API configuration and database packages.

## Organization route test

- Fixed the cached-membership test to resolve the subsequent suspension check.
- Kept the delayed membership response and verified the unknown organization lookup.

## P7-17: Marketing site

- Added landing, pricing, Terms, and Privacy pages with footer navigation and signed-in dashboard action.
- Added sitemap and robots metadata plus Playwright coverage for public page links and console errors.

## P7-14: State pages and permission UX

- Added forbidden, suspended, offline, read-only, loading, and global error states.
- Added suspended organization API errors and direct-write URL permission checks.

## Password reset concurrency

- Lock users before email and refresh tokens during auth transactions to avoid conflicting lock orders.
- Restrict password-reset integration cleanup to the test account and cover concurrent session revocation.

## P7-13: Organization settings

- Added organization name, audit-log filters, and owner-only deletion by typed confirmation.
- Added member ownership transfer; only the current owner can transfer, and the old owner becomes an admin.

## P7-12: Account settings

- Added account profile, password, session, organization leave, and restore controls.
- Added owner-only deleted organization listing and last-owner leave protection.

## P7-11: Organization overview

- Added a role-aware organization overview with member count, quick actions, inbox access, and a read-only summary.
- Added first-action empty states for members and pending invitations.

## P7-06: Confirmation dialogs

- Added a shared accessible AlertDialog wrapper with confirm and cancel coverage.
- Confirmed member removal, platform-admin sign-out, and organization restore; added a Playwright member-removal flow.

## P7-10: Pending invitations

- Added verified-user pending invitation listing and accept-by-id transaction.
- Added onboarding invitation cards and topbar invitation badge with accept actions.

## P7-09: Invitation accept pages

- Fixed anonymous visitors being redirected from the invitation page to login: its session check is now optional.
- Added fragment-based invitation links and previewed organization, role, account, and token state.
- Added signup, signed-in accept, signed-out login, wrong-account sign-out, and unavailable states.

## P1-02: API image security

- Require Alpine BusyBox runtime packages at version `1.37.0-r34` or newer.
- Preserve the existing Alpine package upgrade and non-root runtime.

## P7-07: Auth profile typing

- Preserved repository user fields through the active-user guard.
- Kept profile role mapping and account checks unchanged.

## P7-07: Platform admin mutation typing

- Fixed user-action mutation return type for account updates and logout.
- Preserved existing action results, error handling, and query invalidation.

## P7-07: Platform admin UI

- Added `/admin` organization, user, audit-log, and processing-job views restricted to `PLATFORM_ADMIN`.
- Added typed platform admin API helpers and profile role exposure for the web access gate.
- Separated global platform query keys from tenant keys and preserved prefix invalidation.

## P7-06: Members UI

- Added an organization members table with filtering, sorting, pagination, role changes, removal, and pending invitations.
- Added a validated invite dialog and TanStack Query mutation refreshes for member and invitation changes.

## P6-06: Admin audit and jobs views

- Added platform-admin audit-log and processing-job list endpoints with status and organization filters.
- Added shared observability contracts, pagination support, and focused service tests.

## P6-04: Platform user admin API

- Added platform-admin user search and pagination, account disable/enable, and force logout routes.
- Disable and logout mutations revoke refresh tokens and write platform-admin audit records in the same transaction.

## P6-02: Platform organization admin API

- Added platform-admin organization list and detail endpoints with search, status filtering, pagination, members, plan, usage, and job counts.
- Added shared organization contracts and focused service tests for list pagination and unknown organizations.

## P0-01: Monorepo skeleton

- Added pnpm workspaces, Turborepo tasks, Node 24 pinning, and shared workspace configuration.
- Added empty `shared`, `db`, and `config` packages for later chunks.

## P0-02: TypeScript, ESLint, Prettier

- Added strict shared TypeScript configuration and flat ESLint configuration.
- Added shared Prettier formatting and documented resolved tool versions.

## P0-03: Git hooks and commit rules

- Added Husky hooks for staged lint/format checks and Conventional Commit validation.
- Added pull request and issue templates for consistent chunk delivery.

## P0-04: Typed environment config

- Added Zod-validated environment parsing in `packages/config`.
- Added `.env.example` and unit tests for valid and invalid configuration.
- Made config tests independent of runner `DATABASE_URL` while preserving required validation.

## P1-01: Local services

- Added pgvector PostgreSQL 18 and Mailpit through Docker Compose.
- Bound local ports to loopback and added the `vector` extension init script.

## P1-02: Minimal API

- Added Express 5 app/server split with `/health/live`.
- Added Supertest health coverage and a multi-stage non-root Docker image.

## P1-03: Minimal web

- Added Next.js App Router placeholder with Tailwind 4.
- Added standalone Docker output and local container smoke verification.

## P1-04: CI workflow

- Added GitHub Actions CI for format, lint, typecheck, test, build, and Docker image builds.
- Added concurrency cancellation and the repository CI badge.

## P1-05: CD workflow

- Added SHA-tagged GHCR publishing, Trivy scans, deploy-hook delivery, and API smoke testing.
- Upgraded Alpine packages during API and web runtime image builds.
- Added production environment secrets and a dry-run deployment fallback.
- Compiled config and shared workspace packages before building the API runtime image.
- Added API image smoke coverage to CI and supplied required runtime variables to deploy smoke tests.

## P7-01: App shell

- Added shadcn-style UI primitives, system-aware dark mode, theme controls, and Sonner toasts.
- Added marketing, auth, and dashboard route shells with responsive sidebar and topbar layouts.

## P7-02: API client and TanStack Query

- Added typed credentialed API requests with normalized errors and single-flight 401 refresh.
- Added TanStack Query provider, query-key factories, cache defaults, and global query/mutation error toasts.
- Limited refresh to access-token failures; clear cached data and notify on session expiry.

## P3-01: API middleware chain

- Split API startup configuration from app construction and added HTTP shutdown handling.
- Added request IDs, Pino HTTP logging, Helmet, CORS allowlisting, JSON limits, and cookie parsing.

## P3-02: Errors and validation

- Added typed AppError handling, JSON 404 responses, and Zod request validation.
- Added RFC 9457 problem details and safe malformed JSON or payload limit responses.

## P3-03: Health and readiness

- Added `/health/ready` database check through the database package.
- Added tested 503 responses for missing or unreachable databases.

## P3-04: Rate limiting

- Added configurable in-memory global and auth-route rate limits with standard limit headers.
- Added coverage for global limits and the 11th auth request returning 429.

## P3-05: Pagination and filtering

- Added shared Zod pagination query validation and page/cursor response metadata helpers.
- Documented safe sorting, search, cursor, and database query rules in `docs/api.md`.

## P4-01: Registration and organization bootstrap

- Added validated registration with normalized email, Argon2id hashing, and separate route, controller, and service layers.
- Registration creates only a user; organizations now start on `/onboarding` and are created separately.
- Injected one startup database client into API services and readiness checks; closed it on shutdown.

## Invitation signup

- Added public invitation preview and signup acceptance routes with strict token hashing and shared session creation.
- Added transactional invitation signup that creates one verified user and membership without creating an organization.
- Made `DATABASE_URL` required and tested duplicate-email conflicts and transaction rollback.
- Updated auth and rate-limit tests to use service dependencies and `/api/v1` routes.
- Guarded Husky setup so dependency installs succeed without Git metadata or Git executable in container builds.
- Excluded optional build-tool dependencies from API production deploy to omit TypeScript’s vulnerable Go compiler binary.

## Account and organization bootstrap separation

- Registration now creates only the user and email verification token; organization membership starts through `POST /api/v1/orgs`.
- Organization creation generates normalized random-suffix slugs and atomically creates the owner membership.

## P4-02: Email sender and verification

- Added generic console/SMTP delivery and escaped verification templates; kept token hashing inside auth.
- Parsed SMTP port and secure settings; reject console email delivery in production.
- Added `POST /api/v1/auth/verify-email` with validation and shared bad-token handling.

## P4-03: Login and access token

- Added verified/enabled account checks, successful-login timestamps, and 15-minute signed bearer JWTs.
- Added fixed-algorithm token verification and regression tests for invalid credentials and tampered tokens.

## P4-04: Refresh rotation and reuse detection

- Stored hashed opaque refresh tokens and rotated token families in locked database transactions.
- Set refresh tokens in Secure, HttpOnly, SameSite cookies; reused tokens revoke their family.

## P4-05: Logout

- Added idempotent logout endpoints that revoke the current refresh-token family or all user sessions.
- Cleared the refresh cookie on logout and widened its path to cover auth routes.

## P4-06: Password reset

- Added one-hour, single-use reset tokens stored hashed; successful resets update the password and revoke refresh sessions atomically.
- Added generic forgot-password responses, a Mailpit-backed integration flow, and standard action-button emails linking to verification and reset routes.

## P4-07: Profile and authenticated routes

- Added bearer-token authentication with typed request identity and protected profile endpoints.
- Added profile name updates and verified password changes with atomic refresh-session revocation.

## P5-01: Permission map

- Added shared permission identifiers and role-to-permission matrix; owners hold full access, admins cannot delete organizations or manage billing.
- Added table-driven role matrix tests and a database contract check for shared `MemberRole` values.

## P5-02: Organization authorization

- Added organization membership loading that hides non-member, suspended, and soft-deleted organizations.
- Added typed `req.org`, permission guards, guarded route registration, and tenant-isolation coverage.
- Completed shared guard factory and organization route wiring for collection and tenant organization endpoints.

## P5-03: Organization endpoints

- Added create/list/get/update endpoints; creation assigns authenticated user as owner and lists exclude inactive organizations.
- Added slug validation and conflict handling, plus repository integration and tenant permission tests.

## P5-04: Organization invitations

- Added permission-guarded invitation create/list/revoke endpoints and authenticated acceptance with verified-email matching.
- Added SHA-256 token storage, seven-day expiry, reusable email template, and end-to-end Mailpit coverage.

## P5-05: Member management

- Added guarded role-change and removal endpoints with shared member role validation.
- Added tenant member listing with `MEMBERS_READ` permission and `{ data, meta }` response shape.
- Protected the last organization owner in transactional repository operations.
- Added API, service, role-matrix, and real-Postgres repository regression tests.

## Email verification resend

- Added public resend verification API with a 60-second cooldown and 5-email daily cap.
- Resends replace verification tokens transactionally and send links with tokens in URL fragments.
- Separated expired verification errors from invalid or used verification tokens.

## P5-06: Audit log

- Added tenant audit-log repository and owner/admin paginated read endpoint.
- Recorded invitation and member role/removal sensitive actions through the shared audit service.
- Added audit unit, HTTP, and PostgreSQL repository coverage.

## P5-07: Organization soft delete and restore

- Added owner-only 30-day organization soft deletion and owner/platform-admin restore endpoints.
- Logged delete and restore actions transactionally and hid deleted organizations from tenant reads.

## Database integration test execution

- Corrected account integration tests to call the exported auth repository API.
- Added a CI PostgreSQL service and initialized its schema so integration tests run instead of skipping.
- Passed database URLs through Turbo's test task environment filter.

## P6-01: Platform admin guard and bootstrap

- Added platform-role middleware that rejects missing, disabled, or non-admin users with 403.
- Serialized first-admin bootstrap with a transaction advisory lock; require verified, enabled users and write system audit records.

## Web auth review fixes

- Verify-email reads tokens from the URL fragment only via a StrictMode-safe ref, with distinct expired/invalid/other failure copy and no manual token form.
- Auth mutations that render their own errors use `meta: { silent: true }`; resend buttons enforce a visible 60s cooldown and map 429 to a clear message.
- Exported `PASSWORD_MIN_LENGTH` (12) from `@sparkpilot/shared`, catalogued Zod for web/shared, and added component coverage for fragment tokens, failure texts, and cooldown.

## Web auth hardening follow-ups

- Verify-email uses a `startedRef` guard so StrictMode double effects send one verify request and clears to pathname only.
- Refresh failures clear the session only on 401/403; network and 5xx keep the cached access token.
- `getSafeRedirectPath` parses `next` with the URL constructor and rejects open-redirect bypasses.

## RFC 9457 error contract

- API errors and rate-limit failures now use `application/problem+json`; API tests assert top-level problem fields.
- Documented the problem response fields and updated the web client tests to use `detail` instead of legacy `message`.

## Auth rate-limit placement

- Applied auth limits inside their routes to avoid duplicate request counts.
- Kept organization invitation endpoints on a dedicated limiter.

## Auth rate limits and proxy trust

- Split strict auth limits into independent register, login, email, token, and password buckets; exempted logout routes.
- Exempted health checks from global limits and added validated `TRUST_PROXY_HOPS` configuration.

## Access-token session revocation

- Bound access tokens to refresh-token families and reject revoked, expired, mismatched, or disabled sessions in one repository lookup.
- Kept refreshes in the same family and documented `SESSION_REVOKED` plus the production access-token lifetime.

## P7-04: Route protection and session

- Added a JS-set `sparkpilot_session` marker cookie (Path=/, SameSite=Lax); `proxy.ts` and the dashboard layout redirect to `/login?next=` when it is missing. The refresh cookie keeps Path=/api/v1/auth and is never read by Next.
- Added `useSession` (`/auth/me`) with sign-out, and a session-expired handler in `QueryProvider` that clears the query cache and marker and redirects to login.
- Browser API calls are same-origin: Next rewrites `/api/v1/*` to server-only `API_ORIGIN` (build-time, so pass it as a Docker build arg). Set `TRUST_PROXY_HOPS=1` on the API behind the rewrite so rate limits see client IPs.

## P7-05: Organization context and `<Can>`

- Added `OrgProvider`/`useOrg` (memberships from `GET /orgs`), an org switcher in the topbar, and `<Can>`/`useCan` backed by the shared `can()` matrix; unknown role denies by default.
- The active organization is a stored preference, validated against the API's membership list on every load and cleared on sign-out; `/dashboard` falls back to the last org, first membership, platform admin console, or onboarding.
- Dashboard navigation hides Members and Settings from roles without `members:read` / `organization:update`. Playwright proves a VIEWER sees no write navigation and that forged invite/update calls still return 403.

## P7-08: Onboarding and organization creation

- Added `/onboarding` with organization creation, empty-membership guidance, switcher entry point, and admin-console routing.
- Enforced 5 owned organizations per user and a dedicated create-route limiter; owner creation stays transactional.

## URL-based organization

- Dashboard pages now live under `/dashboard/[orgId]/...`; `/dashboard` redirects to the last used organization (if still a member), else the first membership, else shows the onboarding state.
- `OrgProvider` resolves the URL's `orgId` against `GET /orgs`; unknown ids render `notFound()` after confirming against a fresh list. `localStorage` keeps the last-used preference on switches and direct visits.
- The switcher keeps the first section when changing organization, dropping resource paths. All tenant query keys start with `["org", orgId]`.

## Organization route review fixes

- Retry organization slug collisions with a short random suffix, while retaining the per-user limit.
- Confirm unknown organizations with a successful fresh membership fetch; failed checks offer retry within the dashboard shell.
- Preserve the first section on organization switches and remember direct visits to confirmed organizations.

## P6-03: Organization suspend, restore, and purge

- Added platform-admin suspend and unsuspend operations with transactional audit logs.
- Added confirmed hard purge for soft-deleted organizations; member and widget access remains blocked for suspended organizations.
