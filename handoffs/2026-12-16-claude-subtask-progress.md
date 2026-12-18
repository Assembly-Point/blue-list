# Subtask progress bars, no grey columns
- **Agent:** claude (Sonnet 5.5)

## Asked
Each subtask gets an independent progress bar; remove the greyed-out columns (Triage screenshot).

## Plan
- [x] subtask bars in Triage tree and Tableau sub rows
- [x] remove Triage column shading
- [x] changelog, checks, commit

## Decisions
- Gantt, Kanban, Mindmap, Documents not touched: request was about the list view.
- Tableau heat colours kept (green, not grey).

## Files touched
- components/dashboard/{dashboard-ui-zoom.js,triage-tree.js,triage-tree.css}
- components/table/{table-model.js,table-ui-statut.js}

## Changelog line
Chaque sous-tâche a sa propre barre d’avancement (Triage et Tableau)...

## Retro
- **Verified how:** npm run check; unit tests 2267 pass, 1 fail (sandbox/verify-point-at.js, not from this change); fake Trello in browser.
- **Perfect?** yes for Triage and Tableau.
- **Follow-up:** none.
