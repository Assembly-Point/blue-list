# Demo data marked as test data, removable

## Asked
Mark the blueberry demo data as test data, be able to remove it; keep elements that had major changes.

## Plan
- [x] Label "Données de test" on cards, `test` tag on documents
- [x] Settings button that removes untouched demo items, keeps changed ones
- [x] Test, browser check

## Decisions
- No stored manifest (Trello plugin data is 4096 chars): items are recognised by name and compared with the seed, so boards seeded before this work too.
- Cards are archived; entities and documents deleted. Lists stay.
- "Major change": description, list, completion, dates, scores, blocked, person, place, subtasks, comments, attachments.

## Files touched
components/shared/demo-remove.js, demo-panel.js/.css, demo-blueberry(-data).js, settings.html, test/demo-blueberry.test.js

## Changelog line
Paramètres > Démonstration : données marquées « Données de test » et retirables.

## Retro
Verified how: npm run check, npm run test:unit (2334 pass), demo build in the browser pane.
Perfect? yes on the demo board; not run against a real Trello board.
