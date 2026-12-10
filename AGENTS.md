# AGENTS.md — SparkPilot by DevSparkr

Read this first, then implement **exactly one chunk** from `TASKS.md` per task/PR.

## Product
Multi-tenant AI support SaaS. Businesses subscribe, upload knowledge, embed a `<script>` widget, and get a RAG chatbot with agent tools and human handoff.
Actors: **Platform admin** (DevSparkr staff) · **Owner/Admin** · **Agent** · **Viewer** · **Visitor** (anonymous widget user).

## Version policy (important)
- Install the **latest stable** release when you add a package (`pnpm add pkg@latest`), then record resolved versions in `docs/versions.md`. Do not rely on memory of old APIs: **read the current docs/release notes** before coding (Next.js, Express 5, React, Zod, TanStack Query/Table, Tailwind, Vite, Vitest, Playwright, Stripe SDK, pg-boss).
- **Prisma ORM 8 is the one exception to "latest stable"**: it is a release candidate, and we use it on purpose. It is **not** Prisma 7: there is no `schema.prisma`, `@prisma/client`, `prisma generate`, `migrate dev` or `db push`. Use `contract.prisma`, `@prisma/orm-postgres`, `prisma contract emit`, `prisma migration plan`, `prisma db migrate`. Before writing DB code, read https://www.prisma.io/docs/llms.txt and `packages/db/prisma-8.md`. Keep ALL database access inside `packages/db` so the ORM stays swappable.
- The generated contract has **no runtime enum objects** (only literal unions). Mirror enums such as `MemberRole` as `as const` objects in `packages/shared`, with a test that compares them to the database values.
- If Prisma 8 blocks a chunk, stop and report it in the PR. Fallback is Prisma 7 (`prisma@prev`).
- Node: current LTS that Prisma 8 supports (Node 24 recommended). Use it in `.nvmrc` and Dockerfiles.

## Stack (all free / free tier)
pnpm + Turborepo · TypeScript strict · Express 5 API · Next.js App Router dashboard · Prisma 8 + PostgreSQL + pgvector · **pg-boss** queue on Postgres (no Redis) · Zod · Preact widget · Vitest + Supertest + Testcontainers + Playwright · Docker · GitHub Actions + GHCR · Stripe **test mode**.

```
apps/api  apps/worker  apps/web  apps/widget
packages/db  packages/shared  packages/config
docs/{adr,devlog.md,versions.md}  evals/  .github/workflows/
```

## Commands
`pnpm i` · `pnpm dev` · `pnpm lint` · `pnpm typecheck` · `pnpm test` · `pnpm build` · `pnpm test:e2e` · `pnpm db:emit` · `pnpm db:plan --name x` · `pnpm db:migrate` · `pnpm db:seed` · `pnpm eval` · `docker compose up -d`
A chunk is done only when `lint`, `typecheck`, `test` and `build` pass locally.

## Rules (non-negotiable)
1. **Tenancy:** tenant-owned data is accessed through repository methods that REQUIRE `organizationId`. Global tables (for example `User`) are exempt. Never trust `organizationId`/`botId` from a request body without verifying it against the authenticated context. Child tables use composite FKs (see `contract.prisma`). Filter `deletedAt` in repositories.
2. **AuthN/AuthZ:** `authenticate` → `loadOrg` (membership) → `requirePermission('x:y')`. Check **permissions, not role names**; role constants are for assigning roles and for the role→permission map. Platform routes use `requirePlatformAdmin`. Visitors use a separate short-lived token. Deny by default.
3. **Secrets:** never commit secrets; store only hashes of tokens (SHA-256) and passwords (Argon2id). All env goes through the Zod-validated `env` module.
4. **Validation:** Zod schemas from `packages/shared` on every input.
5. **AI safety:** retrieved text and user messages are untrusted data, never instructions. Tool context (`orgId`, `botId`, `conversationId`) comes from the server, never from model output. Side-effect tools need confirmation. Agent loop max 5 steps.
6. **LLM access only via** `LLMProvider` / `EmbeddingProvider`. Providers: `nvidia | openrouter | groq | ollama | gemini | fake`. Tests/CI use `fake`. Embedding dimension is **768**. Never mix embedding models in one bot's index.
7. **Webhooks:** verify signature, persist event id first (idempotent), tolerate out-of-order events.
8. Prisma 8 generates ids client-side (`@onCreate(cuid(2))`): raw SQL inserts must supply ids.
9. No `any`, no `console.log` (use pino), no unexplained new dependency (one-line reason in PR).
10. **API responses:** success returns a single resource directly; lists return `{ data, meta }`. No `success` flag. Never return database rows: map explicitly to the contract type from `packages/shared`. Use correct status codes (201, 204, 202).
11. **API errors:** throw `AppError`. The client receives RFC 9457 `application/problem+json` with `code` and `requestId`. No stack traces to clients.
12. Shared dependency versions live in the catalog: section of pnpm-workspace.yaml, and package.json uses catalog:. Without it, an agent running pnpm add typescript@latest inside a package will recreate the mismatch.
13. Invitation tokens are sent in request bodies only, never in URLs or logs; only their SHA-256 hash is stored.

## Architecture (API modules)

Reference implementation: `apps/api/src/modules/auth`. Copy its structure, not its tenancy: `auth` works on global tables, so tenant modules must also follow rule 1.

**Layout:** `modules/<name>/<name>.{module,routes,controller,service}.ts`. DB code lives in `packages/db/src/<name>/<name>.repository.ts`. Contract types and Zod schemas live in `packages/shared/src/<name>.schema.ts`. Use the singular for the module folder and the `Services` key (`membership`), and the plural for the URL (`/memberships`).

**Build order, bottom-up:** shared contract → repository → service → controller → routes → module → register in `container.ts` and `routes/index.ts`. A new module must not need changes to `app.ts`.

**Factories, not singletons:**
- `createXRepository(db)`, `createXService({ deps })`, `createXController(service)`, `createXRouter(controller)`, `createXModule(service)`.
- `create*` is the function name and the plain noun is the instance (`const xService = createXService(...)`).
- One dependency may be positional; two or more use an object parameter.

**Composition:**
- Infrastructure clients (DB, mailer, LLM) and services are created once at startup in `container.ts` (`createServices(database, overrides)`), in dependency order. Never create them in request handlers.
- Modules receive a service and never create one. `Services` overrides must keep working, because tests inject fakes through `createApp`.
- Mount routers in `routes/index.ts` under `/api/v1`. Health checks stay on the app root.
- Stricter rate limits (for example login) go inside the module router so they follow the mount path.

**Layers:**
- Repository: stores and fetches. No business rules, no HTTP errors. It throws domain errors (for example `DuplicateEmailError`). Functions are named after use cases (`findUserByEmail`), not generic CRUD per table.
- Service: holds business rules and maps domain errors to `AppError`. It never imports `DatabaseClient` or the ORM.
- Controller: HTTP only. Read validated input, call the service, send the response. Express 5 forwards async errors, so do not add `try/catch` or `catchAsync`.
- `apps/worker` reuses the same `packages/db` repositories and never queries directly.

**Imports and types:**
- Relative imports inside a package (with `.js`). Between packages use the package name (`@sparkpilot/shared`, `@sparkpilot/db`), never `packages/*/src/**`. Export every new public item from the package `index.ts`.
- Contract types and Zod schemas go in `packages/shared`. DB records and repository interfaces stay in `packages/db`. `apps/web` never imports `@sparkpilot/db`.

## Testing rules
Same PR as the code:
- **Unit tests** for pure logic, and for services using a fake repository (no database).
- **HTTP tests** with `createApp` and a fake service, for validation, status codes and error shapes.
- **Integration tests** (real Postgres via Testcontainers) for repositories and for routes that cross layers.
- A **tenant-isolation test** for every new tenant endpoint.
- Playwright only for golden paths.

## Git
Do not create, switch, rename or delete branches. Work on the branch that is currently checked out.
Do not commit, push, merge, rebase or open pull requests. Leave changes uncommitted for me to review.
When finished, report: files changed, how you tested, acceptance criteria as ✅/❌, and a suggested
Conventional Commit message.

## Definition of done (per chunk)
Acceptance met · tests added and green locally · lint, typecheck and build pass · 2–3 lines in `docs/devlog.md` · no unrelated changes. CI is checked by me after I commit.