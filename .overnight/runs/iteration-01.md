# Iteration 1 (2026-12-18)

1. Inspected: repo state, handoffs, OPEN follow-ups, statistics and mindmap goal code.
2. Discovered: Mindmap writes goal links with the graph id `t:<cardId>`; WorkOS.places and withTaskProject match the bare card id, so a task linked from the Mindmap showed no project in Tableau/Kanban/Gantt and kept a stale link when moved.
3. Changed: `linkEnd` in mindmap-model-level.js (on load and every write through goalsWith / toggleServes).
4. Tests: node --check on three files; npm run check ok; npm run test:unit 2488 tests, 2485 pass, 0 fail (3 skipped, as at baseline); new test/mindmap-goal-links.test.js 4 pass.
5. Not run: browser check of the Mindmap (no real or fake Trello board run in this iteration).
6. Regressions: none in the unit suite.
7. Remaining: see .overnight/STATE.md.
