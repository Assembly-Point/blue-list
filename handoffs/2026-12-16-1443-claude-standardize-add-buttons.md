# Standardize "add" buttons and placeholders
- **Agent:** claude (Haiku 5.5), partly implemented 2026-12-17
- **Asked at:** 2026-12-16 14:43 (local)
- **Finished at:** 2026-12-17 (triage views only; rest open)

## Asked
Make "Nouvelle sous-tâche", "Cliquer pour ajouter…" and similar add controls consistent: each has an icon, same wording style, and says what it adds ("etc.": apply the same to any other add control found).

## Plan
- [x] inventory: about 60 matches in 23 files (`rg "Cliquer pour ajouter|Nouvelle "`); triage views done, the rest below
- [x] one wording "Ajouter une/un <chose>" in the triage views (Personne, lieu, étiquette, description, sous-tâche, prochaine action); a choice gets "Choisir un projet / une échéance / une priorité / un résultat" with a pencil and no plus
- [ ] one shared helper and CSS for all views: not done, each view still has its own empty-state markup
- [x] `ti-plus` only for add; dimmed empty values unchanged
- [ ] sub-sub-task variants (`completion-tree.js`, `completion-ui-nested.js`) and `automations-editor.js` / `automations-connectors.js` / `docs-ui-paint.js` / `entities-ui-paint.js` still say "Cliquer pour ajouter…" or "Nouvelle …": open
- [x] AGENTS.md line updated (section 11)
- [x] changelog, `npm run check`, `npm run test:unit`
- [ ] browser pane at narrow width, on `main`: not run

## Decisions
- AGENTS.md empty-value line replaced by the "Ajouter/Choisir" rule.
- Placeholders in the triage sub-task field: "Ajouter une sous-tâche".

## Pointers
- Done: `components/dashboard/triage-ui.js` (entity, fillNote, valueButton, sub add), `components/dashboard/triage-tree.js` (`EMPTY_CELL`, `editButton`)
- Open: the files listed in Plan
- Related: `2026-12-16-1443-claude-add-label-button.md`

## Changelog line
"Champs vides : « Ajouter une personne », « Ajouter un lieu », « Choisir un projet »… remplacent « Cliquer pour ajouter… », avec une icône."

## Retro
- **Verified how:** unit tests and `npm run check`; no render.
- **Perfect?** no: only the triage views are covered; see Plan.
