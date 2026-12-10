Read AGENTS.md first. Implement exactly one chunk: invitation preview and "accept with signup".

## Goal
A person with no account can open an invitation link, create their account, and join the inviting organization in one step. No organization is created for them. People who already have an account keep using the existing authenticated accept endpoint, unchanged.

## Current behavior (verify in the code first)
- `POST .../invitations/accept` requires `guards.authenticate`, takes the user id from the access token, and `acceptInvitation` runs in one transaction with row locks: invitation by `tokenHash`, organization ACTIVE and not deleted, user verified and not disabled, user email equals invitation email, no existing membership.
- Register creates only a user (previous chunk). Login creates the access token and a refresh session, and the controller sets the refresh cookie.
- Find how the existing invitation routes are mounted and add the new routes next to them, under the same prefix.

## Required changes
1. Shared (packages/shared): add Zod schemas and types: `previewOrganizationInvitationSchema` ({ token }) and `acceptInvitationWithSignupSchema` ({ token, name, password }). Reuse the existing `name` and `password` rules from `registerSchema` (extract shared field schemas if needed; do not duplicate or weaken them).
2. Repository (packages/db, in the invitation repository):
   - `previewInvitation({ tokenHash, now })` returns `{ organizationName, email, accountExists }`, or throws `OrganizationInvitationUnavailableError` (expired, accepted, revoked, unknown token, organization not active/deleted: all the same error).
   - `acceptInvitationWithSignup({ tokenHash, name, passwordHash, now })` runs ONE transaction: lock the invitation by token hash and check availability exactly like `acceptInvitation`; lock the organization and check ACTIVE and not deleted; if a user with the invitation email already exists throw a new `OrganizationInvitationAccountExistsError`; create the User with email = invitation.email, `emailVerifiedAt = now`, given name and passwordHash; create the Membership with the invitation role; set `acceptedAt = now`; return `{ user: { id, email, name }, organizationId, role }`. Map a unique-violation on the user email (race) to the same account-exists error, and a duplicate membership to the existing member error. Never create an Organization.
3. Service: hash the token with SHA-256 exactly as the existing accept flow does; never log or return the token. `preview` and `acceptWithSignup` map domain errors: unavailable -> 410 `INVITATION_UNAVAILABLE` (one generic message for all unavailable cases), account exists -> 409 `ACCOUNT_EXISTS` ("An account already exists for this email. Log in to accept the invitation."). `acceptWithSignup` hashes the password with `hashPassword`, then creates the session by REUSING the login session logic (extract a shared function from `login`; no duplicated token code) and returns the same shape as login plus `{ organizationId, role }`.
4. Controller/routes: two PUBLIC routes (no `authenticate`), both with `validate({ body: ... })`: `POST .../invitations/preview` (200) and `POST .../invitations/accept-with-signup` (201, sets the refresh cookie with the same options as login, refresh token excluded from the JSON body). Use POST with the token in the body, never in the URL or query string.
5. Rate limiting: apply the stricter auth rate limiter to both routes inside the router, so it follows the mount path.

## Rules to respect
- Public endpoints must be deny-by-default on information: preview returns only organizationName, email and accountExists, and only for a valid token.
- The user's email always comes from the invitation, never from the request body.
- Services never import DatabaseClient; transactions live in the repository.
- No new dependencies, no `any`, no `console.log`, relative imports with `.js`.

## Tests (same change)
- Unit (fake repository): preview success; unavailable -> 410; accept-with-signup success returns tokens and role; account exists -> 409; password is hashed; the token is hashed before reaching the repository.
- HTTP (createApp with fakes): validation errors -> 400; refresh cookie set (HttpOnly) and refresh token absent from the body; preview needs no Authorization header.
- Integration (real Postgres): success creates exactly one User (email verified, email equal to the invitation email), one Membership with the invited role, marks the invitation accepted, and creates zero Organizations; reusing the same token a second time -> 410; expired and revoked tokens -> 410; suspended organization -> 410 and no User row left behind; existing account for the email -> 409 and the invitation stays pending; two simultaneous submissions of the same token -> exactly one succeeds.
- Confirm the existing authenticated accept endpoint and its tests still pass unchanged.

## Docs
Update docs/api.md for both endpoints and the new error codes. Add 2-3 lines to docs/devlog.md. Add to AGENTS.md: "Invitation tokens are sent in request bodies only, never in URLs or logs; only their SHA-256 hash is stored."

## Out of scope
Web UI, resend/revoke endpoints, the inviter role-escalation check, audit logging, changes to login or register, email templates.

## Done when
`pnpm check` passes (Docker running) and no unrelated files changed.

## Git and report
Do not create branches, commit, or push. Leave changes uncommitted. Report: files changed, how you tested, acceptance criteria as ✅/❌, assumptions made, and a suggested Conventional Commit message.