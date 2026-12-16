# Assistant box on every page, with controls
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-16 17:15 (local)
- **Finished at:** 2026-12-16 17:50

## Asked
An AI chat box at the bottom of every page, with controls for tools access, power, context size and model. Reading taken: the box already docked on the 7 views; add the controls there, and mount the same box on the other Trello-backed pages.

## Plan
- [x] prefs model (`assistant-dock-prefs.js`) + unit tests
- [x] settings popover (`assistant-dock-settings.js`, gear button in the box)
- [x] `KanbanAI.run` takes `llm`, `allow`, `access`, `contextCards`
- [x] boot script for non-view pages (`assistant-dock-boot.js`)
- [x] changelog line; checks pass

## Decisions
- Tools access = which board writes are applied (Lecture none, Écriture create+update, Tout also archive). Enforced in code after the reply, and told to the model.
- Power = reasoning effort + token budget; effort is sent only to GPT-5 / o-series models.
- Boot loads the scripts listed in `table.html` minus the view shell (one source of truth), only when `TrelloPowerUp` exists. Pages without the SDK (profile, changelog, status, backup) get no box.

## Files touched
- `components/shared/assistant-dock-{prefs,settings,boot}.js`, `assistant-dock.{js,css}`, `components/kanban/kanban-ai.js`
- view pages (prefs + settings scripts), `settings/statistics/performance/journey/notes.html` (boot), `test/assistant-dock-prefs.test.js`

## Changelog line
Assistant : réglages dans la boîte (outils, puissance, contexte, modèle), et la boîte apparaît aussi dans Paramètres, Statistiques, Performance, Parcours et Notes.

## Retro
- **Duration:** 35 min
- **Verified how:** unit tests (prefs, dock, kanban-ai), `npm run check`, browser on fake-trello: popover on Table, box mounted on Statistiques, Lecture blocks a create and sends max_tokens 3500.
- **Wasted time on:** other (another session committed my half-done page edits; CRLF broke scripted edits).
- **Faster next time:** use Edit, not scripts, on CRLF files.
- **Perfect?** no: Paramètres, Performance, Journey, Notes boot path only checked on Statistiques; Mindmap/Docs/Entities/Gantt/Kanban/Dashboard views not each opened.
