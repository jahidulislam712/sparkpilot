# API pagination and filtering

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

## Organization creation

`POST /api/v1/orgs` requires authentication and accepts `{ "name": "Analytical Engines" }`.
The organization module generates a normalized slug with a random suffix.
The same name may create multiple organizations with different slugs.
