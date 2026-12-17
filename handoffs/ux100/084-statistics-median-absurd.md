# statistics-median-absurd

- **Batch:** 09 (Notes, Entites, Statistiques, Performance, History, Console, Automations)
- **Seen:** Statistics

## Asked
Delai median reads 8 744,9 jours, which is clearly wrong for demo data.

## Plan
- [x] Find the date bug in statistics-model.js and fix it with a test.
- [ ] checked; committed; on `main`

## Decisions
- Root cause: `createdAt` trusted any 24-hex id. An id whose timestamp is before Trello (2011) or after now is a fixture, copied or skewed id, and it skewed the median. Now it counts as unknown (`StatisticsModel.createdAt`); insights reuse that parser.
- Not reproduced on the demo board: demo cards come from the Trello API, so their ids are real. The exact 8 744-day case is inferred from the value, not replayed from the user's board.

## Files owned by the batch
`components/keep/*, entities/*, statistics/*, performance/*, history/*, console/*, automations/*`

## Retro
- **Status:** done (not committed); tests in `test/statistics-plausible-dates.test.js`
- **Changelog line:** fr: Le délai médian des statistiques ignore les cartes dont l’identifiant date d’avant Trello ou du futur. 
