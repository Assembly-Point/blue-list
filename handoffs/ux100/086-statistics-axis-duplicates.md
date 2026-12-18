# statistics-axis-duplicates

- **Batch:** 09 (Notes, Entites, Statistiques, Performance, History, Console, Automations)
- **Seen:** bar chart

## Asked
The y axis repeats 1,1,1,0,0 labels.

## Plan
- [x] Use integer unique ticks (`frame()` in `statistics-ui.js` skips a repeated label; each line sits at its value).
- [ ] checked; committed; on `main`

## Files owned by the batch
`components/keep/*, entities/*, statistics/*, performance/*, history/*, console/*, automations/*`

## Retro
- **Status:** done (not committed); visual check not run
- **Changelog line:** fr: Les axes du graphique des statistiques n’affichent plus de graduations en double. 
