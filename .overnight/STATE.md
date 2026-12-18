# Overnight improvement loop: state

Branch: claude/project-thread-fd804m (base: origin/main d83f85e). Never merge to main; PRs assigned to AldeRoberge.
Baseline (2026-12-18 06:40 UTC): npm run check ok; npm run test:unit 2484 tests, 0 fail, 3 skipped.
Current: 2488 tests, 0 fail, 3 skipped.

## Done
- Iteration 1: Mindmap goal links stored with bare card ids (handoffs/2026-12-18-0633-claude-mindmap-goal-links.md)

## Next candidates (from handoffs/OPEN.md, verified still open)
- Assistant composer partly under the bottom bar at 375x812 (needs a visual check)
- Annuler/Rétablir disabled on Dashboard, Parcours, Notes, Entités, Assistant, Réglages
- Documents, Notes, Entités, Dashboard, Statistiques still keep their own headers (page-toolbar)

## Resume
From a fresh session: `git fetch origin && git checkout claude/project-thread-fd804m`, `npm ci`, `npm run check`, `npm run test:unit`, then pick the next candidate in handoffs/OPEN.md.
