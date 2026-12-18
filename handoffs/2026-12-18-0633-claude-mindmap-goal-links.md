# Mindmap goal links stored with bare card ids

- **Agent:** claude (Haiku 5.5), overnight improvement loop, iteration 1
- **Asked at:** 2026-12-18 06:32 (UTC, cloud session)
- **Finished at:** 2026-12-18 06:50 (UTC)

## Asked
Alex's overnight brief: find and fix real product problems, one small verified change per PR, no merge to `main`. Picked the open follow-up "a goal link drawn in the Mindmap starts at `t:<cardId>`, but `WorkOS.places` keys on the card id".

## Plan
- [x] Baseline: `npm run check` ok, `npm run test:unit` 2484 tests, 0 failing (3 skipped)
- [x] Trace the write path: `M.goalsWith` / `M.toggleServes` in `components/mindmap/mindmap-ui-edge.js`
- [x] Add `linkEnd` (drops the `t:` prefix) in `mindmap-model-level.js`, applied on load and on every write
- [x] New test `test/mindmap-goal-links.test.js` (4 outcome tests)
- [x] Changelog line (French), this handoff
- [ ] Browser check on the fake Trello (not run: no real board here)

## Decisions
- Fix at the model and the write choke point, not in `places()`: stored data stays one shape for Tableau, Kanban, Gantt.
- Legacy `t:` links are healed in `normalizeGoals`, so they are stored bare the next time the Mindmap saves goals. Until then Tableau may still miss them.
- Goal ids start with `g:`, so stripping only the `t:` prefix cannot touch a goal.

## Files touched
- components/mindmap/mindmap-model-level.js
- components/mindmap/mindmap-model-hull.js (exposes `linkEnd`)
- components/mindmap/mindmap-ui-edge.js
- test/mindmap-goal-links.test.js
- CHANGELOG.md

## Changelog line
Carte mentale : un lien vers un objectif tracé depuis une tâche est enregistré comme celui de Tableau, Kanban et Gantt, donc la tâche affiche bien son projet et ne garde pas d'ancien lien.

## Retro
- **Duration:** about 20 minutes
- **Verified how:** node --check on the three files, `npm run check`, full `npm run test:unit` (2488 tests, 2485 pass, 0 fail), new test file.
- **Wasted time on:** the first pass checked the stale OPEN lines (statistics median guard and zz-scratch specs were already fixed on main).
- **Faster next time:** grep the OPEN follow-ups against main before reading code.
- **Perfect?** no
- **Follow-up:** check on a real or fake Trello board that a Mindmap goal link appears under the project in Tableau; check that unlinking from the Mindmap still works (the unlink key is translated the same way).
