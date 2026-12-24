## Summary
- Complete P8-01 through P8-03 bot implementation.
- Add tenant bot CRUD, bot list management, settings, live appearance preview, and install snippet.
- Preserve organization isolation and permission checks across bot API and dashboard actions.

## Acceptance criteria
- [x] P8-01 bot CRUD supports public keys, allowed domains, prompts, theme, tools, embedding model, and soft delete.
- [x] P8-02 bot table supports status toggles, optimistic rollback, create, delete, and permission-aware actions.
- [x] P8-03 bot settings include live appearance preview and an install tab.
- [x] Install snippet includes `widget.js`, the bot ID, and `async`.
- [x] Tenant bot cache keys and API requests remain organization-scoped.
- [x] WRITE permission is required for bot updates and settings changes.

## Tests
- [ ] `pnpm test:unit`
- [ ] `pnpm test:integration`
- [ ] `pnpm typecheck`
- [ ] `pnpm check`