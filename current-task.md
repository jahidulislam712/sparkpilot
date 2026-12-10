Read AGENTS.md first. Implement exactly one chunk: resend email verification.

## Goal
Let an unverified user request a new verification email. Login keeps returning 403 `EMAIL_NOT_VERIFIED` (unchanged); the web app will offer a "Resend" button that calls this endpoint.

## Verify first
Read how verification tokens are created, stored (hash only), expired, and consumed today (`verify-email`, mailer, repository). Reuse that code. Do not duplicate token logic.

## Required changes
1. Shared: add `resendVerificationSchema` ({ email }, same trim and lowercase normalization as `loginSchema`).
2. Route: `POST /api/v1/auth/resend-verification`, public, `validate({ body })`, with the strict auth rate limiter applied inside the auth router. Always responds `202` with a generic body such as `{ message: "If the account needs verification, an email has been sent." }`, identical for unknown, already-verified, disabled, and cooldown-blocked cases.
3. Repository: one method, e.g. `replaceEmailVerificationToken({ userId, tokenHash, expiresAt, now, minIntervalSeconds })`, in ONE transaction: lock the user, delete the previous token(s), insert the new one, and return `false` (no change) if a token was issued less than `minIntervalSeconds` ago. Cooldown logic lives in the transaction, not in a separate read.
4. Service `resendVerification(input)`: look up the user; only when the user exists, is not verified, and is not disabled, create a token (random value, SHA-256 hash stored, 24 hour expiry), call the repository with a 60 second cooldown, and send the email only when the repository returned `true`. Never reveal the outcome to the caller. Never log the token.
5. Daily cap: at most 5 verification emails per user per 24 hours (enforced in the same repository transaction; if you need a counter column or table, keep it minimal and explain in the report).
6. `verify-email`: make an expired token return 410 `VERIFICATION_TOKEN_EXPIRED` and an unknown, used, or invalid token return 400 `VERIFICATION_TOKEN_INVALID`. Check the existing behavior and tests first; change only what is needed.
7. The email link must point to the web app page (use the existing Zod-validated web URL env variable) with the token in the URL fragment, not a query string. If the existing link differs, report it and fix only the link builder.

## Rules to respect
Services never import DatabaseClient; transactions live in repositories. Map responses explicitly. No new dependencies, no `any`, no `console.log`, relative imports use `.js`.

## Tests (same change)
- Unit (fake repository and mailer): unverified user sends one email; unknown, verified, disabled, and cooldown-blocked cases send none and return the same result; token is hashed before reaching the repository.
- HTTP (createApp with fakes): valid body -> 202; invalid body -> 400; the response body is identical for all cases.
- Integration (real Postgres): resending invalidates the old token; two requests within the cooldown create one token; the sixth request in 24 hours creates none; an expired token -> `VERIFICATION_TOKEN_EXPIRED`, then resend and verify succeeds.
- Existing login, register, and verify-email tests still pass.

## Docs
Update docs/api.md (new endpoint, error codes, limits). Add 2-3 lines to docs/devlog.md.

## Out of scope
Web UI, changing login, "change email", cleanup jobs for unverified accounts.

## Done when
`pnpm check` passes (Docker running) and no unrelated files changed.

## Git and report
Do not create branches, commit, or push. Leave changes uncommitted. Report: files changed, how you tested, acceptance criteria as ✅/❌, assumptions made, and a suggested Conventional Commit message.