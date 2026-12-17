# statistics-negative-value

- **Batch:** 09 (Notes, Entites, Statistiques, Performance, History, Console, Automations)
- **Seen:** Statistics lower tiles

## Asked
A tile shows -3 723.

## Plan
- [x] Fix the calculation; clamp or show "-" when not computable; add a test.
- [ ] checked; committed; on `main`

## Decisions
- The negative age came from ids timestamped after now (filtered in `createdAt` now, see 084). Ages are also clamped at 0 in `StatisticsInsights.compute`, and a non-computable median shows "–".

## Files owned by the batch
`components/keep/*, entities/*, statistics/*, performance/*, history/*, console/*, automations/*`

## Retro
- **Status:** done (not committed); tests in `test/statistics-plausible-dates.test.js`
- **Changelog line:** fr: Les âges et délais négatifs ne sont plus affichés dans les statistiques. 
