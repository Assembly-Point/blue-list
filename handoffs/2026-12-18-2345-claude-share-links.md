# Liens publics d’avancement (Partager)

- **Agent:** claude
- **Asked at:** 2026-12-18 23:45
- **Finished at:** 2026-12-19 00:40

## Asked
Share public links to custom dashboards: make a new public view, pick which projects and tasks, and it shows a nice phone-friendly todo list like Apple Notes, where the checkboxes are progress circles, with every sub task, and an overall progress bar with time estimates at the top centre. Example: share my progress before a trip with someone close.

## Plan
- [x] Pure model: project → card → sub task tree from the board, estimate-weighted roll-up, pick by ticked ids (components/share/share-model.js + tests)
- [x] Data Worker: /share/api/views (create, read, replace, delete with an edit key), stored in the WorkStore Durable Object like the roadmap (+ tests)
- [x] Site Worker: forwards /share/api/*, writes the view's title and percent into the link preview of /share?v=
- [x] Public page share.html: Notes look, yellow rings (ProgressRing), sticky overall bar with time left, light and dark, phone first
- [x] Shared "Partager" dialog from the tab-strip tools in every view that loads the board (Tableau, Gantt, Kanban, Mindmap, Documents, Dashboard, Calendrier); links update themselves
- [x] changelog line
- [x] checks pass; committed; PR merged

## Decisions
- A link is a snapshot of the ticked part of the board, republished when the dialog opens and quietly (at most every 10 min) when a view loads: Trello stays the source of truth, the public page never reads Trello.
- No sign-in for readers; the edit key is kept in this browser (localStorage per board), only its SHA-256 is stored.
- Ticking a project or a card covers everything under it, so new cards and sub tasks show up on the next update.

## Files touched
- New: components/share/{share-model,share-dialog,share-public}.js + .css, share.html, workers/trello-sheet-sync/src/share.js, test/share-api.test.js, test/share-model.test.js
- Changed: worker/index.js, wrangler.jsonc, workers/trello-sheet-sync/src/{index.js,work/store.js}, components/shared/nav-tools.js, table/gantt/kanban/mindmap/docs/dashboard/calendar.html, docs/guide/{fr,en}/views.md, CHANGELOG.md, handoffs/OPEN.md

## Changelog line
Partager : un lien public de votre avancement (projets, tâches et sous-tâches choisis) s’ouvre comme une note, avec un cercle de progression par tâche et une barre globale avec le temps restant.

## Retro
- **Duration:** about 1 h
- **Verified how:** npm run check, npm run test:unit, Playwright screenshots (fake Trello, mocked API) of the dialog and the public page at 390 and 1280, light and dark
- **Wasted time on:** share button missing in Playwright: the fake Trello redirects first visits to onboarding (set tp-onboarded)
- **Faster next time:** set tp-onboarded in every screenshot script
- **Perfect?** no: live check pending, see OPEN.md
