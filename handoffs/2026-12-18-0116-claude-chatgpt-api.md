# API for ChatGPT (secret key, OpenAPI)

- **Agent:** claude
- **Asked at:** 2026-12-18 01:16
- **Finished at:** 2026-12-18 02:10

## Asked
Alex will be on the move and wants ChatGPT to read and update Blue List through an API protected by a secret. Reading taken: a REST API on the existing Worker for /app, /work and /life, with a key per account and an OpenAPI schema a Custom GPT Action can import.

## Plan
- [x] `work/api-v1-model.js`: pure task view, patch parsing, key format (tests in `test/work-api-v1.test.js`)
- [x] `work/api-v1.js`: routes `/<app>/api/v1/*` (board, tasks list/search/get/create/update), Bearer key, Trello or native board behind one adapter
- [x] `work/api-v1-openapi.js`: OpenAPI 3.1 at `/<app>/api/v1/openapi.json` (public, operationIds, servers)
- [x] `work/api-v1-keys.js`: `/<app>/api/v1/key` page (session) to create or replace the key; hash kept in the account store (`apikey` bucket, hidden, wiped by erase)
- [x] changelog line
- [x] tests and `npm run check` pass; committed; PR merged

## Decisions
- Key format `bl_<app>_<account>_<secret>`: the account part finds the store without a global index; only the SHA-256 of the secret is stored, the key is shown once.
- No delete route: ChatGPT archives (`archived: true`), which the app can undo.
- Labels by name; unknown names come back in `warnings` instead of failing the write.
- Same-origin rule does not apply to the Bearer routes (no cookie is read there, so no CSRF).

## Files touched
- `workers/trello-sheet-sync/src/work/api-v1*.js`, `work/index.js`, `work/store.js`, `test/work-api-v1.test.js`, `docs/chatgpt-api.md`, `CHANGELOG.md`

## Changelog line
API pour ChatGPT : une clé secrète (page /app/api/v1/key, aussi sur /work et /life) permet à un GPT de lire, chercher, créer, déplacer, terminer et archiver vos tâches. Schéma OpenAPI à importer : /app/api/v1/openapi.json.

## Retro
- **Duration:** about 55 min
- **Verified how:** unit tests (model, routes against a fake store and board); not run against the deployed Worker.
- **Wasted time on:** wide search (which of the three repos "my app" meant).
- **Faster next time:** docs/work.md first.
- **Perfect?** no: Worker deploy and a real ChatGPT Action not tried from here.
- **Follow-up:** after the Deploy run, open https://bluelist.io/app/api/v1/key, create the key, import the schema in a GPT and ask it "what is due this week?" (also in `OPEN.md`).
