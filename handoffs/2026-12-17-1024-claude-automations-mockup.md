# Automations page: node UI and task framework (mockup first)
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-17 10:24 (local)
- **Finished at:**

## Asked
Implement /app/automations for real, with good-looking nodes and a performant task framework. Start with a UI mockup and show it before building.

## Plan
- [x] read the current concept page (components/automations/)
- [x] mockup (editor, list; light, dark, phone) in tmp/mockups/, shown to the owner
- [ ] owner approves the direction
- [ ] build: UI and Worker runner (durable queue, webhooks, encrypted secrets)

## Decisions
- Owner: blocks are verb sentences (Quand je reçois..., Si..., Alors créer une carte), not nouns.
- Mockup only this round; no product file touched. Renders stay in tmp/.
- Proposed runner: Durable Object queue with alarms (event driven, no polling).

## Files touched
- `handoffs/2026-12-17-1024-claude-automations-mockup.md`

## Changelog line
none: not user-visible

## Retro
- To fill when the build lands.
