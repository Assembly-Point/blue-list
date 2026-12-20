# Assistant follow-up question after creating a card

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-20 17:05
- **Finished at:** 2026-12-20 17:30

## Asked
When the assistant does more than a simple answer (e.g. "Create a card to buy cereals"), create the card, then ask a follow-up ("What kind of cereals?") the user can answer or ignore; the answer updates the card. Reading taken: the existing dock task panel (CardQuick) is the "popup panel"; the question sits under it.

## Plan
- [x] kanban-ai: optional `followUp` in the reply schema, `title` on update, never assume
- [x] dock: question, answer chips, free answer, Passer, max 2 rounds, answer sent about that card only
- [x] unit tests, changelog
- [ ] look at it in the browser (not done)

## Decisions
- One question at a time, with 2 to 4 chips; no answer leaves the card untouched (fits PR 65/71: invent nothing).
- Dock only (Table, Gantt, Kanban, Mindmap, Documents all share it). The full Assistant page chat is untouched.

## Files touched
- `components/kanban/kanban-ai.js`, `components/shared/assistant-dock.js`, `components/shared/assistant-dock.css`, `test/kanban-ai.test.js`

## Changelog line
Assistant : après avoir créé une tâche, il pose une question de suivi sous la carte.

## Retro
- **Duration:** 25 min
- **Verified how:** tests (kanban-ai, assistant-dock), npm run check. No browser look.
- **Wasted time on:** nothing.
- **Faster next time:** n/a
- **Perfect?** no: layout and a real model reply not looked at.
- **Follow-up:** open a dock page with `npm run test:pw:serve`, type "Crée une carte pour acheter des céréales", check the question under the card at phone width.
