# Directory submission kit (Claude, ChatGPT)

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-21 11:15

## Asked
Prepare what is needed to list the MCP connector in the Claude and ChatGPT directories.

## Plan
- [x] listing texts, test cases, checklist, plugin ZIP builder
- [x] tool annotations, domain check route, privacy paragraph
- [x] checks pass; committed; on `main`

## Decisions
- `docs/submission/listing.json` is the one source of the texts.
- `updateTask` is now `destructiveHint: true` (it overwrites fields).
- No screenshots: neither directory asks for them for a connector without its own UI.

## Changelog line
none: not user-visible.

## Retro
- **Verified how:** unit tests, check, ZIP integrity, one render of the listing texts.
- **Perfect?** no: ZIP not uploaded to OpenAI; reviewer account and demo video are the owner's.
- **Follow-up:** `docs/submission/README.md`, steps 1 to 3.
