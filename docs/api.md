# API pagination and filtering

## Rate limits and proxy configuration

The global per-IP limit uses `RATE_LIMIT_POINTS` requests per `RATE_LIMIT_DURATION_SECONDS`; health checks are exempt.
Each auth bucket allows `AUTH_RATE_LIMIT_POINTS` requests per `AUTH_RATE_LIMIT_DURATION_SECONDS`.

| Routes                                                                                                                                  | Strict per-IP bucket                                 |
| --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `POST /api/v1/auth/register`                                                                                                            | Registration                                         |
| `POST /api/v1/auth/login`                                                                                                               | Login                                                |
| `POST /api/v1/auth/forgot-password`, `POST /api/v1/auth/resend-verification`                                                            | Email actions, shared                                |
| `POST /api/v1/auth/reset-password`, `POST /api/v1/auth/verify-email`                                                                    | Token actions, shared                                |
| `POST /api/v1/auth/change-password`                                                                                                     | Password change                                      |
| `GET /api/v1/auth/me`, `PATCH /api/v1/auth/me`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`, `POST /api/v1/auth/logout-all` | Global limit only                                    |
| `POST /api/v1/orgs/invitations/preview`, `POST /api/v1/orgs/invitations/accept-with-signup`                                             | Separate invitation bucket, same auth limit settings |

`GET /api/v1/auth/me` and `PATCH /api/v1/auth/me` include `platformRole`. The web uses it only for navigation; `/admin/*` authorization is always enforced by the API database guard.

Set `TRUST_PROXY_HOPS` to the exact number of trusted reverse-proxy hops; default is `0`.
Leave it at `0` unless requests pass through a trusted proxy, or clients could spoof forwarded IP headers.

List endpoints use `paginationSchema` and `paginate` from `@sparkpilot/shared`.
No list endpoints exist yet; apply this contract when adding one.

## Query parameters

| Parameter | Meaning                           | Rules                                        |
| --------- | --------------------------------- | -------------------------------------------- |
| `page`    | 1-based page number               | Integer ≥ 1; omit for page 1                 |
| `limit`   | Maximum items per response        | Integer 1–100; defaults to 20                |
| `cursor`  | Opaque cursor for the next page   | 1–512 characters; cannot combine with `page` |
| `sort`    | Sort field and optional direction | `field` or `field:asc` / `field:desc`        |
| `search`  | Search text                       | Trimmed; maximum 200 characters              |

Page example: `GET /resources?page=2&limit=20&sort=createdAt:desc&search=invoice`

Cursor example: `GET /resources?cursor=<opaque-token>&limit=20&sort=createdAt:desc`

## Query and response rules

Parse query parameters with `paginationSchema` before using them.
Map `sort` through each endpoint's server-side field allowlist; never interpolate client text into SQL.
Apply `search` and tenant filters in the database query, not after fetching rows.
Use stable ordering with a unique tie-breaker for cursor pagination.
Treat cursors as untrusted input and bind them to the same sort and filters.

For page mode, query the requested page and total count, then call `paginate(rows, params, { total })`.
For cursor mode, query `limit + 1` rows and call `paginate(rows, params, { cursorFor })`.
The helper trims the extra row and returns a next cursor only when another page exists.

Both modes return `{ data, pagination }`.
Page metadata includes `page`, `limit`, `total`, `totalPages`, `hasNextPage`, and `hasPreviousPage`.
Cursor metadata includes `limit`, `cursor`, `nextCursor`, and `hasMore`.

## Error responses

Errors use RFC 9457 `application/problem+json` responses with SparkPilot extension fields:

```json
{
  "type": "about:blank",
  "title": "Bad Request",
  "status": 400,
  "detail": "Request validation failed",
  "code": "VALIDATION_ERROR",
  "requestId": "request-id",
  "details": [{ "field": "email", "message": "Invalid email" }]
}
```

`status` matches the HTTP status. `detail` describes the error; `code` is stable for client handling.
`details` contains validation or domain-specific data, or `null`. `requestId` matches the `X-Request-Id` response header.
Clients must not expect the legacy `{ "error": { "message": ... } }` envelope.
Unexpected server errors expose a generic `detail` in production and never include stack traces.

## Access-token sessions

Access tokens carry the refresh-session family ID in `sid`. Logout, logout-all, password changes, and password resets revoke affected families immediately.
`401 SESSION_REVOKED` means the session is missing, revoked, expired, disabled, or owned by another user.
Tokens without `sid`, invalid tokens, and expired tokens return `401 INVALID_ACCESS_TOKEN`.
Keep production `ACCESS_TOKEN_TTL_MINUTES` near 15 minutes; do not extend it to replace refresh-token rotation.

## Bots

Tenant bot routes use `/api/v1/orgs/:orgId/bots`.

- `POST /api/v1/orgs/:orgId/bots` creates a bot and returns `201`.
- `GET /api/v1/orgs/:orgId/bots` lists active, non-deleted bots.
- `GET /api/v1/orgs/:orgId/bots/:botId` gets one bot.
- `PATCH /api/v1/orgs/:orgId/bots/:botId` updates one or more bot fields.
- `DELETE /api/v1/orgs/:orgId/bots/:botId` soft deletes a bot and returns `204`.

Create and update payloads use bare hostnames in `allowedDomains`; URLs, wildcards, ports, and paths are rejected.
`publicKey` is generated and safe to embed publicly. `embeddingModel` comes from `EMBEDDING_PROVIDER`.

## Registration

`POST /auth/register` accepts:

```json
{
  "email": "ada@example.com",
  "name": "Ada",
  "password": "a password with at least 12 characters"
}
```

Email is trimmed and lowercased before storage. Names are trimmed. Passwords must contain 12–128 characters.
Registration returns `201` with the created user only; password hashes are never returned.
An existing email returns `409` with code `EMAIL_ALREADY_REGISTERED`.

Set `TEST_DATABASE_URL` to an isolated, migrated PostgreSQL database to run registration transaction tests.
Those tests insert uniquely named records and remove them after each test.

## Email verification resend

`POST /api/v1/auth/resend-verification` accepts `{ "email": "ada@example.com" }` publicly and always returns `202` with the same generic message.
Unknown, verified, disabled, cooldown-blocked, and daily-cap-blocked accounts receive no outcome details.
A resend has a 60-second cooldown and a limit of 5 emails per user per 24 hours.
Each successful resend invalidates previous verification tokens; verification links contain the token in the URL fragment.

Verification errors:

- `410 VERIFICATION_TOKEN_EXPIRED`: the verification token expired.
- `400 VERIFICATION_TOKEN_INVALID`: the verification token is unknown, used, or invalid.

## Organization creation

`POST /api/v1/orgs` requires authentication and accepts `{ "name": "Analytical Engines" }`.
The organization module generates a normalized slug and retries collisions with a random suffix.
The same name may create multiple organizations with different slugs.
Each user can own at most 5 organizations. A sixth create returns `409 ORGANIZATION_LIMIT_REACHED`.

Tenant organization routes return `403 ORGANIZATION_SUSPENDED` when a member tries to access a suspended organization.

## Invitation preview and signup

`POST /api/v1/orgs/invitations/preview` accepts `{ "token": "<invitation-token>" }` publicly and returns `organizationName`, `email`, `accountExists`, and `role`.
`POST /api/v1/orgs/invitations/accept-with-signup` accepts `{ "token": "<invitation-token>", "name": "Ada", "password": "..." }` publicly and creates the verified account, membership, and login session.
Both routes are public and use the auth rate limit. Invitation tokens must be sent in request bodies; they are never returned or stored as plaintext.

Errors:

- `410 INVITATION_UNAVAILABLE`: invitation is unknown, expired, revoked, accepted, or belongs to a deleted or suspended organization.
- `409 ACCOUNT_EXISTS`: an account already exists for the invitation email; log in, then use the authenticated accept endpoint.

## Audit logs

`GET /api/v1/orgs/:orgId/audit-logs` requires `AUDIT_LOGS_READ` permission and supports page pagination plus `action`, `from`, and `to` filters.
Owners and admins can list tenant-sensitive actions such as invitation creation/revocation/acceptance and member role/removal changes.

## Platform organization administration

`GET /api/v1/admin/orgs` requires an active platform administrator and supports search, status, sort, and page or cursor pagination.
`GET /api/v1/admin/orgs/:id` requires an active platform administrator and returns organization members, subscription plan, usage records, and processing job count.
Unknown or soft-deleted organizations return `404 ORGANIZATION_NOT_FOUND`.
`POST /api/v1/admin/orgs/:id/restore` requires a platform administrator and restores a deleted organization.
`POST /api/v1/admin/orgs/:id/suspend` and `POST /api/v1/admin/orgs/:id/unsuspend` change organization status and block member and widget access while suspended.
`DELETE /api/v1/admin/orgs/:id/purge` requires `{ "confirmation": "PURGE" }`. The organization must be soft-deleted first.

## Platform user administration

`GET /api/v1/admin/users` requires an active platform administrator and supports search, enabled/disabled filtering, sort, and page or cursor pagination.
`POST /api/v1/admin/users/:id/disable` disables the account and revokes active refresh tokens. Platform administrator accounts are protected.
`POST /api/v1/admin/users/:id/enable` restores account access. `POST /api/v1/admin/users/:id/logout` revokes all refresh tokens for a normal user.
Unknown users return `404 USER_NOT_FOUND`. Protected platform administrator account changes return `409 PLATFORM_ADMIN_ACCOUNT_PROTECTED`.

## Platform audit and processing jobs

`GET /api/v1/admin/audit-logs` requires an active platform administrator and supports page or cursor pagination.
Optional filters are `organizationId`, `actorType`, and `action`.
`GET /api/v1/admin/jobs` requires an active platform administrator and supports page or cursor pagination.
Optional filters are `status`, `organizationId`, and `type`.

## Organization soft delete

`DELETE /api/v1/orgs/:orgId` requires `ORGANIZATION_DELETE` and soft-deletes the organization for 30 days. Deleted organizations are hidden from member reads.
`POST /api/v1/orgs/:orgId/restore` allows an owner to restore within the 30-day window. It returns `410 ORGANIZATION_RESTORE_WINDOW_EXPIRED` after that window.
`GET /api/v1/orgs/deleted/mine` lists recently deleted organizations where the authenticated account is an owner.
`POST /api/v1/orgs/:orgId/leave` removes the authenticated account from the organization. It returns `409 LAST_OWNER_REQUIRED` when the account is the final owner.

## Organization members and invitations

Tenant members require `MEMBERS_READ`; invitation creation and revocation require `MEMBERS_INVITE`; role changes require `MEMBERS_CHANGE_ROLE`; removals require `MEMBERS_REMOVE`.
`GET /api/v1/orgs/:orgId/members` lists direct members. `PATCH /api/v1/orgs/:orgId/members/:memberId` accepts `{ "role": "OWNER" | "ADMIN" | "AGENT" | "VIEWER" }`.
Role `OWNER` is an ownership-transfer operation: only the current owner may transfer ownership, and the current owner becomes `ADMIN` atomically.
`DELETE /api/v1/orgs/:orgId/members/:memberId` returns `204`. `GET /api/v1/orgs/:orgId/invitations` lists pending invitations.
`POST /api/v1/orgs/:orgId/invitations` accepts `{ "email": "...", "role": "ADMIN" | "AGENT" | "VIEWER" }` and returns `201`.
`DELETE /api/v1/orgs/:orgId/invitations/:invitationId` returns the revoked invitation.
`GET /api/v1/orgs/invitations/mine` requires a verified active account and lists pending, unexpired invitations.
`POST /api/v1/orgs/invitations/:invitationId/accept` accepts a pending invitation for the authenticated user's verified email.
Another user's invitation id and unavailable invitations return `404 INVITATION_NOT_FOUND`; already existing membership returns `409 MEMBER_ALREADY_EXISTS`.
