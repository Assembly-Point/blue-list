# Demo environment (blueberry farm)

## Asked
"Create demo environment" in settings: entities, documents, information; about growing and selling blueberries.

## Plan
- [x] Seeder (components/shared/demo-blueberry*.js) and Settings section
- [x] Test against the open app's own board (NativeBoard)
- [x] Look at Settings, Tableau, Entités, Documents, Mindmap on the fake Trello

## Decisions
- Matched by name: a second run only adds what is missing, never deletes.
- Projects and objective go in the goal map (Mindmap / "Projet" column), not the hidden legacy Goals settings.
- Mindmap ignored task links made by Tableau, Kanban and Gantt (card id vs `t:<id>`): fixed.

## Changelog line
In CHANGELOG.md (went in with c3d1e53, a parallel session's commit).

## Retro
Verified how: unit tests, headless Edge on e2e/fake-trello. Not run against real Trello or /app.
Wasted time on: parallel sessions rewriting settings.html mid-edit.
Perfect? no (follow-up in OPEN.md).
