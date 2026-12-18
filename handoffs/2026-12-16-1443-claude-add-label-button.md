# "Ajouter une étiquette" button on the labels property
- **Agent:** claude (Haiku 5.5), implemented 2026-12-17
- **Asked at:** 2026-12-16 14:42 (local)
- **Finished at:** 2026-12-17 (code and changelog; browser check not run)

## Asked
When a task already has labels (screenshot: "Étiquettes: Culture"), the row needs a visible "Add label" button; today only clicking the chip area opens the picker.

## Plan
- [x] in `entity()` for `labels` with values, add a trailing button (`ti-plus`, title and aria-label "Ajouter une étiquette") that opens the same picker
- [x] hover changes colour only; empty state now says "Ajouter une étiquette" (see standardize-add-buttons)
- [ ] check the same row elsewhere (mindmap panel, Documents props): not done. Documents (`components/docs/docs-ui-paint.js` l.723) still shows "Cliquer pour ajouter…" for labels
- [x] changelog line, `npm run check`, `npm run test:unit` (2401 pass)
- [ ] look in browser pane, on `main`: not run (no visual check of the new button yet)

## Decisions
- Labels only, as asked. Personnes and Lieux share `entity()`: extending is one condition if wanted.

## Pointers
- `components/dashboard/triage-ui.js` `entity()`; styles `.tri-ent-row`, `.tri-ent-add` in `triage-ui.css`
- Picker: `CardEntities.open('labels', ...)` in `components/shared/card-entities.js`

## Changelog line
"Étiquettes : un bouton + à côté des étiquettes déjà choisies pour en ajouter une."

## Retro
- **Verified how:** unit tests and `npm run check`; no render (visual not looked at).
- **Perfect?** no: browser check and the Documents/mindmap rows are open.
