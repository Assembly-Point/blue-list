# MCP connector for ChatGPT and Claude

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-20 12:02 (local)
- **Finished at:** 2026-12-20 12:15

## Asked
A connector so ChatGPT and Claude can drive https://bluelist.io/app/. Reading taken: an MCP server on top of the existing bearer-key API (`/app/api/v1`), not a new auth system.

## Plan
- [x] MCP route `/<app>/api/v1/mcp` (JSON-RPC, stateless), five tools reusing the REST routes
- [x] Key page shows the MCP address
- [x] Tests (initialize, tools, errors, batch, ?key=, CORS)
- [x] Docs, changelog, OPEN follow-up
- [ ] checks pass; PR merged

## Decisions
- Reuse `handleTasksApi` so rules, limits and the no-delete policy cannot drift.
- `?key=` allowed on `/mcp` only, for clients that cannot set a header.
- OAuth left out: needs an owner decision (see OPEN.md).

## Files touched
- `workers/trello-sheet-sync/src/work/api-v1-mcp.js` (new), `api-v1.js`, `api-v1-keys.js`, `api-v1-openapi.js`
- `test/work-api-v1.test.js`, `docs/chatgpt-api.md`, `CHANGELOG.md`, `handoffs/OPEN.md`

## Changelog line
Connecteur MCP : ChatGPT, Claude et les autres clients MCP peuvent lire et modifier vos tâches...

## Retro
- **Duration:** about 13 minutes.
- **Verified how:** tests (test/work-api-v1.test.js, 8 pass); not run against a real client or deployed.
- **Wasted time on:** nothing.
- **Faster next time:** nothing.
- **Perfect?** no: Bearer only, no OAuth, so claude.ai and ChatGPT connector screens cannot use it yet.
- **Follow-up:** OAuth decision (OPEN.md).
