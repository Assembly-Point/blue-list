# OAuth for the MCP connector

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-21 10:47
- **Finished at:** 2026-12-21 11:00

## Asked
Build OAuth so claude.ai and ChatGPT can connect to the MCP server without a key.

## Plan
- [x] OAuth server (discovery, registration, consent, tokens), disconnect on the key page
- [x] tests, docs, changelog line
- [x] checks pass; committed; on `main`

## Decisions
- /app only: `.well-known` sits at a domain root and /work, /life do not own alderoberge.com's.
- Stateless client registration (signed id, own signing key); codes and grants in the account store, hashed.
- OAuth tokens open `/mcp` only, not the REST routes.

## Files touched
- `workers/trello-sheet-sync/src/work/{oauth,oauth-page,page-shell,api-v1,api-v1-keys,app,index,store}.js`, `src/index.js`
- `worker/index.js`, `wrangler.jsonc`, `components/work/work-sw.js`, `test/work-oauth.test.js`, `docs/chatgpt-api.md`

## Changelog line
Connecteur MCP : connexion Google et approbation, sans clé.

## Retro
- **Duration:** about 13 minutes.
- **Verified how:** unit tests (whole flow through the router, fake store), check, one render of both pages (phone and desktop).
- **Wasted time on:** nothing.
- **Faster next time:** nothing.
- **Perfect?** no: not yet connected from a real claude.ai or ChatGPT account.
- **Follow-up:** add `https://bluelist.io/app/api/v1/mcp` as a connector in claude.ai and approve.
