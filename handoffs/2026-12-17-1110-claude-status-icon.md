# One icon for "En cours"
- **Agent:** claude (Sonnet 5.5)

## Asked
Use the same "En cours" icon everywhere.

## Plan
- [x] half circle in Gantt, Table, card statut field, progress label; changelog; `main`

## Decisions
- `half`, the one the dropdowns already showed. `circle-half-2` had no glyph in vvd-icons.

## Files touched
- statut-match.js, table-model.js, gantt-ui-chart.js, priority-ui-statut-field.js, completion-ui-completion.js, design language data, tests

## Changelog line
« En cours » a maintenant la même icône partout.

## Retro
- **Verified how:** unit tests and structure check; icons rendered on the design language page only.
- **Perfect?** no: the views themselves were not opened.
- **Follow-up:** none.
