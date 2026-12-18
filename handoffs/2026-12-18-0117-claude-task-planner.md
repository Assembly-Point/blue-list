# Background AI planner on new tasks

- **Agent:** claude (cloud session)
- **Asked at:** 2026-12-18 01:17 (local)
- **Finished at:** 2026-12-18

## Asked
Let a powerful AI work in the background on every new task: add details, fix spelling, order the steps logically, fill missing fields by inference. Run it when a task is created. Reading taken: Blue List cards, any view, through the member's own AI provider.

## Plan
- [x] Pure model `components/planner/planner-model.js`: prompt, reply parsing, what to write (only empty fields, title only for spelling)
- [x] Runner `components/planner/planner.js`: queue, waits for the creator's own writes, capable tier, writes, toast with Annuler
- [x] Hook in `PriorityTrello.createCard` (every view's create path); linked subtask cards skip it
- [x] Setting in Paramètres > Assistant (on by default, needs a connected AI)
- [x] Scripts on every page that loads the agent; table.html carries it to dock-boot pages
- [x] Unit tests `test/planner.test.js`
- [x] Changelog line
- [x] `npm run check`, unit tests; PR merged

## Decisions
- Client side, with the member's saved provider: that is where the key lives; the Worker never sees it.
- "Very powerful": the provider's `capable` tier (`modelForTier`), whatever the saved chat model.
- Never overwrite what the person typed: description, subtasks, due date, impact, ease and urgency are filled only when empty; the title only changes when the change is a spelling fix (small edit distance).
- Re-reads the card just before writing, so edits made while the AI thinks win.
- One Annuler in a toast restores the card as it was.

## Files touched
- `components/planner/planner-model.js`, `components/planner/planner.js`, `components/priority/priority-trello-sort-actions.js`, `components/completion/completion-trello-completion-data-completion.js`, `settings.html`, pages that load the agent, `components/planner/planner.css`, `components/shared/assistant-dock-boot.js`, `docs/guide/{fr,en}/assistant.md`, `test/planner.test.js`, `CHANGELOG.md`

## Changelog line
Nouvelles cartes : l’IA complète en arrière-plan chaque carte créée (fautes du titre, description, sous-tâches dans l’ordre, impact, facilité, urgence, durée, échéance déduite), sans toucher ce que vous avez rempli ; Annuler dans le message remet la carte comme avant. Se désactive dans Paramètres > Assistant.

## Retro
- **Duration:** about 60 min.
- **Verified how:** test/planner.test.js (model, and the runner end to end with fake Trello and AI, Annuler included); npm run check; full unit suite (2474 pass); toast rendered at 390 and 1100 px, light and dark. Not run against a real AI.
- **Wasted time on:** wide search: finding the one create path shared by every view.
- **Faster next time:** `PriorityTrello.createCard` is the single task-create path.
- **Perfect?** no: not tried with a real provider on bluelist.io.
- **Follow-up:** on bluelist.io with a connected AI, create a card titled with a typo and check the toast, the fields and Annuler (line in OPEN.md).
