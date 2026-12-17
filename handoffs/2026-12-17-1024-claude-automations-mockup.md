# Automations page: node UI and task framework (mockup first)
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-17 10:24 (local)
- **Finished at:** 2026-12-17

## Asked
Implement /app/automations for real, with good-looking nodes and a performant task framework. Start with a UI mockup and show it before building.

## Plan
- [x] read the current concept page (components/automations/)
- [x] mockup (editor, list; light, dark, phone) in tmp/mockups/, shown to the owner
- [x] owner approves the direction
- [x] build: UI and Worker runner (durable queue, webhooks, encrypted secrets), changelog, guide, on main

## Decisions
- Owner: blocks are verb sentences (Quand je reçois..., Si..., Alors créer une carte), not nouns.
- Built in workers/trello-sheet-sync/src/work/automations/ and components/automations/. No "Publier" button: changes save at once.
- Only blocks the Worker really runs are offered.
- Proposed runner: Durable Object queue with alarms (event driven, no polling).

## Files touched
- `handoffs/2026-12-17-1024-claude-automations-mockup.md`

## Changelog line
none: not user-visible

## Retro
- **Verified how:** unit tests (engine, schedule, secrets); local wrangler end to end (webhook, wait, alarm); Playwright renders, desktop, phone, dark.
- **Perfect?** no: Telegram, Discord, OpenRouter not tried with real accounts (see OPEN.md).
