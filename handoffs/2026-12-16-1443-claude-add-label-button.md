# "Ajouter une étiquette" button on the labels property
- **Agent:** none yet (written by claude, Sonnet 5.5; implementation not started)
- **Asked at:** 2026-12-16 14:42 (local)
- **Finished at:**

## Asked
When a task already has labels (screenshot: "Étiquettes: Culture"), the row needs a visible "Add label" button; today only clicking the chip area opens the picker.

## Plan
- [ ] in `entity()` for `labels` with values, add a trailing button (`ti-plus` is allowed: it adds; title and aria-label "Ajouter une étiquette") that opens the same picker
- [ ] hover changes colour only; empty state keeps "Cliquer pour ajouter…"
- [ ] check the same row elsewhere (mindmap panel, Documents props); say which were covered
- [ ] changelog line, `npm run check`, look in browser pane, on `main`

## Decisions
- Labels only, as asked. Personnes and Lieux share `entity()`: extending is one condition if wanted.

## Pointers
- `components/dashboard/triage-ui.js` `entity()` ~l.944 and l.966; styles for `.tri-ent`
- Picker: `CardEntities.open('labels', ...)` in `components/shared/card-entities.js`

## Changelog line
Suggested: "Un bouton « Ajouter une étiquette » à côté des étiquettes."

## Retro
