Read AGENTS.md first. One chunk, apps/api + packages/db: bind access tokens to their session so logout revokes them immediately.

Verify first: how createAccessToken, the authenticate guard, the refresh-token/session tables (familyId, revokedAt) and the revoking code paths (logout, logout-all, change-password, reset-password, disabling a user) work today.

1. createAccessToken: add a `sid` claim (the session's familyId). Login, accept-with-signup (if it exists) and refresh must pass the right familyId, so a refresh keeps the same sid.
2. authenticate guard: after signature and expiry checks, require `sid`; look up the active session by familyId through an authRepository method (indexed lookup, one query) and also check the user is not disabled. Throw 401 `SESSION_REVOKED` when the session is missing, revoked, expired, or belongs to a different user; set request.auth.userId only after this passes. Tokens without `sid` are rejected with 401 `INVALID_ACCESS_TOKEN`.
3. Confirm logout, logout-all, change-password, reset-password and disabling a user already revoke the affected sessions; fix any path that does not.
4. apps/web: add `SESSION_REVOKED` to `refreshableAuthErrors` in api-client.ts. Update its tests.
5. Docs: docs/api.md (new error code), docs/devlog.md, and a note that production ACCESS_TOKEN_TTL_MINUTES should be about 15 (do not change the local .env value).

Tests: copy an access token, logout, reuse it -> 401 SESSION_REVOKED; same after logout-all, password change, password reset, and disabling the user; a fresh login works while the old token still fails; refresh keeps the same sid; an expired token still returns the expired-token code; the guard makes exactly one session query per request.

Do not commit. Run pnpm check and report files changed, ✅/❌, assumptions, and a Conventional Commit message.