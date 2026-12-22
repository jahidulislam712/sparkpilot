Read AGENTS.md first. One chunk, apps/web: fix review findings in the URL-based organization context.
1. org-provider.tsx: call notFound() only when the unknown id is confirmed by a successful fresh fetch (`isFetchedAfterMount && !isFetching && !query.isError`); on a failed refetch show the error state with Retry, never a 404.
2. org-provider.tsx: `status` is "ready" for an orgId route only when `organization` is non-null; otherwise "loading".
3. Make the unknown-org 404 render inside the dashboard shell (sidebar and header stay): do the check in a client component rendered from app/(dashboard)/dashboard/[orgId]/layout.tsx and add app/(dashboard)/dashboard/not-found.tsx. Verify by opening /dashboard/not-a-real-org; report what renders.
4. switchOrgPath: keep only the first path segment after the org id (/dashboard/a/bots/x -> /dashboard/b/bots); drop deeper segments and the query string.
5. Call setLastUsedOrgId when the provider confirms the URL's organization, not only on switch.
Tests: unknown id -> 404 only after a successful fresh list; a failing refetch shows the error state and no 404; "ready" never occurs without an organization; switchOrgPath cases (/dashboard/a/bots/x, /dashboard/a, query strings); last-used org updated on direct visit.
Do not commit. Run pnpm check and report files changed, ✅/❌, assumptions, and a Conventional Commit message.