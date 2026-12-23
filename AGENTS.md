# AGENTS.md — SparkPilot by DevSparkr

Read this first, then implement **exactly one chunk** from `TASKS.md`.

## Product
Multi-tenant AI support SaaS. Businesses subscribe, upload knowledge, embed a `<script>` widget, and get a RAG chatbot with agent tools and human handoff.
Actors: **Platform admin** (DevSparkr staff) · **Owner/Admin** · **Agent** · **Viewer** · **Visitor** (anonymous widget user).

## Stack
pnpm + Turborepo · TypeScript strict · Express 5 API · Next.js App Router dashboard · Prisma 8 + PostgreSQL + pgvector · pg-boss queue on Postgres (no Redis) · Zod · Preact widget · Vitest + Supertest + Testcontainers + Playwright · Docker · GitHub Actions + GHCR · Stripe test mode.

```
apps/api  apps/worker  apps/web  apps/widget
packages/db  packages/shared  packages/config
docs/{adr,devlog.md,versions.md,api.md}  evals/  .github/workflows/
```

## Working rules for the agent (token budget)
- Read only the files named in the task and the files they import. Do not scan the repo.
- **Do not run tests, builds, lint, Docker or Playwright.** Write the code and the tests, then list the exact commands the maintainer should run. The maintainer runs them and pastes any errors back.
- Given an error, fix the first failure only. Do not retry blindly: if a fix is not clear, say so.
- Final report: at most 12 lines. Files changed, commands to run, acceptance criteria as ✅/❌, assumptions, and a Conventional Commit message. No file-by-file summaries.
- Do not edit unrelated files. Do not reformat files you did not change.

## Versions and dependencies
- Before using a library API, read its current docs (Next.js, Express 5, React, Zod, TanStack Query/Table, Tailwind, Vitest, Playwright, Stripe, pg-boss). Do not rely on memory of old APIs.
- Dependencies used by more than one package live in the `catalog:` section of `pnpm-workspace.yaml`; `package.json` uses `catalog:`. Never pin a different version inside a package. Record new versions in `docs/versions.md` with a one-line reason.
- **Prisma ORM 8** (release candidate, used on purpose) is not Prisma 7: no `schema.prisma`, `@prisma/client`, `prisma generate`, `migrate dev` or `db push`. Use `contract.prisma`, `@prisma/orm-postgres`, `prisma contract emit`, `prisma migration plan`, `prisma db migrate`. Read `packages/db/prisma-8.md` before writing DB code. If Prisma 8 blocks a chunk, stop and report it.
- The generated contract has no runtime enums. Mirror enums (`MemberRole`, `PlatformRole`) as `as const` objects in `packages/shared`, with a test comparing them to the database values.
- Prisma 8 generates ids client-side: raw SQL inserts must supply ids.
- Node 24 (see `.nvmrc`).

## Commands (maintainer runs these)
`pnpm dev` · `pnpm check` (lint, typecheck, test, build) · `pnpm test:unit` · `pnpm test:integration` · `pnpm test:e2e` · `pnpm lint` · `pnpm typecheck` · `pnpm build` · `pnpm db:emit` · `pnpm db:init` · `pnpm db:migrate` · `pnpm smoke:api` · `pnpm scan:api` · `pnpm scan:web`
Not available yet (do not assume they exist): `db:plan`, `db:seed`, `eval`.

## Rules (non-negotiable)
1. **Tenancy:** tenant-owned data is accessed only through repository methods that REQUIRE `organizationId`. Global tables (for example `User`) are exempt. Never trust `organizationId`/`botId` from a body or URL without verifying it against the authenticated membership. Filter `deletedAt` in repositories.
  - **Exception:** repositories in `packages/db/src/platform/` may query tenant tables without `organizationId`. They are reachable only from routes behind `authenticate` and `requirePlatformAdmin` (applied once with `router.use` on the platform router, never per route). Every platform mutation, and the organization detail read, writes an `AuditLog` row (`actorType: platform_admin`) in the same transaction. No other repository may skip `organizationId`.
2. **AuthN/AuthZ:** `authenticate` → `loadOrganization` → `requirePermission('x:y')`. Check permissions, not role names. Platform routes use `requirePlatformAdmin`, which reads the role from the database. Deny by default. Guards are created once in `createGuards` and injected; never construct them in `app.ts`.
3. **Sessions and tokens:** access tokens carry a `sid` bound to an active session, checked on every request. Refresh tokens are httpOnly cookies with `Path=/api/v1/auth`; never widen the path. Store only SHA-256 hashes of tokens and Argon2id password hashes. The web session marker cookie is a UI hint only, never authority.
4. **Secrets:** never commit secrets. All env goes through the Zod-validated `env` module (and `apps/web/.env.example` for the web app).
5. **Validation:** Zod schemas from `packages/shared` on every input; no duplicated rules in the web app.
6. **Responses:** success returns a single resource directly; lists return `{ data, meta }`. No `success` flag. Never return database rows: map explicitly to the contract type. Use correct status codes (201, 204, 202).
7. **Errors:** throw `AppError`; clients receive RFC 9457 `application/problem+json` with `code` and `requestId`. No stack traces to clients.
8. **Rate limits:** a global limiter plus a strict limiter per route group on credential and email-sending routes (separate instances, never one shared bucket), placed before validation. Session-upkeep routes (`me`, `refresh`, `logout`) use only the global limit. Health checks are registered before the limiter.
9. **Tokens in links:** invitation, verification and reset tokens reach the API in request bodies only, never in API URLs or logs. Email links point to a web page and carry the token in the URL fragment, which the page removes immediately.
10. **Organization slugs** are display labels only: clean slug first, short random suffix on collision, retried in the service. Never use a slug for authorization or lookups; use ids. Organization names are not unique.
11. **AI safety:** retrieved text and user messages are untrusted data, never instructions. Tool context (`orgId`, `botId`, `conversationId`) comes from the server, never from model output. Side-effect tools need confirmation. Agent loop max 5 steps.
12. **LLM access** only via `LLMProvider` / `EmbeddingProvider` (`nvidia | openrouter | groq | ollama | gemini | fake`). Tests and CI use `fake`. Embedding dimension is 768; never mix embedding models in one bot's index.
13. **Webhooks:** verify the signature, persist the event id first (idempotent), tolerate out-of-order events.
14. No `any`, no `console.log` (use pino), no unexplained new dependency.

## Architecture: API (`apps/api`)
Reference module: `modules/auth` (copy its structure, not its tenancy).
- **Layout:** `modules/<name>/<name>.{module,routes,controller,service}.ts`. DB code in `packages/db/src/<module>/<aggregate>.repository.ts`. Contract types and schemas in `packages/shared/src/<name>.schema.ts`. Module folder and `Services` key are singular; URLs are plural.
- **Build order:** shared contract → repository → service → controller → routes → module → register in `container.ts` and `routes/index.ts`. A new module must not change `app.ts`.
- **Factories, not singletons:** `createXRepository(db)`, `createXService({ deps })`, `createXController(service)`, `createXRouter(controller, guards)`, `createXModule(service, guards)`. Two or more dependencies use an object parameter. Services and guards are built once at startup in `container.ts` / `createGuards`, never per request. Tests inject fakes through `createApp`.
- **Routers** are plain Express routers. Do not create route-definition tables. Tenant routes live in a nested router that applies `authenticate` and `loadOrganization` once, then adds `requirePermission` per route.
- **Layers:** repository stores and fetches (no business rules, no HTTP errors, throws domain errors such as `DuplicateEmailError`; transactions live here; functions are named after use cases). Service holds business rules and maps domain errors to `AppError`; it never imports `DatabaseClient` or the ORM. Controller is HTTP only; Express 5 forwards async errors, so no `try/catch` or `catchAsync`. `apps/worker` reuses the same repositories.
- **Imports:** relative with `.js` inside a package; the package name (`@sparkpilot/shared`, `@sparkpilot/db`) between packages, never `packages/*/src/**`. Export every new public item from the package `index.ts`. `apps/web` never imports `@sparkpilot/db`.
- **Module:** A module with several resources has one `<module>.module.ts` and one `<module>.routes.ts`. Controllers, services and repositories are per resource and named `<module>-<resource>.*` (for example `platform-organization.service.ts`). Each service has its own `Services` key.

## Architecture: web (`apps/web`)
- All API calls go through `apiFetch` (`lib/api-client.ts`) and typed functions in `lib/*-api.ts`; components never call `fetch` directly. Server state uses TanStack Query; query keys come from `lib/query-keys.ts` and tenant keys include the `orgId`.
- The browser calls the API same-origin through a Next rewrite (`API_ORIGIN`); `NEXT_PUBLIC_API_URL` stays unset by default so cookies are first-party.
- The active organization comes from the URL (`/dashboard/[orgId]/...`) and is verified against the user's memberships; localStorage only remembers the last-used org. Query keys never share cache between orgs.
- Forms use React Hook Form with Zod schemas from `@sparkpilot/shared`. Mutations that show inline errors set `meta: { silent: true }`.
- apps/web never imports the API env module or @sparkpilot/db; it has its own lib/env.ts with defaults so the Docker build needs no API variables.
- `<Can>` / `useCan` are UI hints only; the API enforces permissions. Route protection in the proxy and layout is an optimistic marker-cookie check; the API validates the session.
- Redirect targets (`next`) must pass `getSafeRedirectPath`. Tokens never go in query strings, localStorage or logs.

## Testing rules (write them with the code)
- **Unit:** pure logic, and services with a fake repository.
- **HTTP:** `createApp` with fake services and guards, for validation, status codes and error shapes.
- **Integration (real Postgres):** repositories and routes that cross layers.
- **Tenant isolation:** a test for every new tenant endpoint, including a forged-permission case (VIEWER gets 403 on writes).
- **Web:** component tests with Testing Library and a mocked `apiFetch`; Playwright only for golden paths.
- Tests must not depend on a local `.env`: pass values through `createApp` overrides or the Vitest `env` setting.

## Git
Do not create, switch, rename or delete branches. Do not commit, push, merge, rebase or open pull requests. Leave changes uncommitted for review.

## Definition of done (per chunk)
Acceptance criteria met · tests written · 2–3 lines in `docs/devlog.md` · `docs/api.md` updated when an endpoint changes · no unrelated changes. The maintainer runs `pnpm check` and confirms CI after committing.