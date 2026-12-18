# Error status messages to the panel

- **Agent:** claude
- **Asked at:** 2026-12-18 06:25 (container time, UTC)
- **Finished at:** 2026-12-18 06:45

## Asked
"Convert status messages": the one-line error status texts and the Parcours toasts left out of the previous pass now use the shared error panel too.

## Plan
- [x] Status builders send their error kind to `TpErrors.notify` and clear the inline line: Gantt, Tableau, Kanban, Mindmap, Dashboard, task panel, profile, task types
- [x] Assistant: connect, provider tests, composer and memory errors (assistant scope)
- [x] Documents save failure (status keeps "Non enregistré", the panel carries the reason and Réessayer), cover upload
- [x] Calendrier load and write, Drive sync (retry = same sync), import, Réglages save failures
- [x] Parcours: `M.toast(text, 'error')` on the 14 "Pas enregistré / Pas créée / Pas annulé / Pas rétabli" calls
- [x] changelog line; checks pass; committed; on `main`

## Decisions
- Conversion sits in each builder, not at the 85 call sites, guarded by `global.TpErrors` so a page without the module keeps its old line.
- A toast with Réessayer stays until answered; one without leaves after 12 s. Only one toast at a time.
- Left inline on purpose: field rules ("Ce type existe déjà", link not valid), guidance notices (Calendrier "Ajoutez d’abord une liste", revoked access banner), Keep's quiet AI fallback, save-state chips of work-saves.
- Gantt load failure no longer repeats its text in the status bar: the chart area shows the panel.

## Files touched
- `components/shared/{error-panel,task-panel}.js`, `settings.html`
- `components/{gantt/gantt-ui-bar,gantt/gantt-ui-chart,table/table-ui-statut,kanban/kanban-ui-smart,mindmap/mindmap-ui-node,dashboard/dashboard-ui-project}.js`
- `components/{agent/agent-connect,agent/agent-ui-agent,agent/memory-ui,docs/docs-ui-folder,docs/docs-ui-hist,calendar/calendar-ui,drive/drive-ui,onboarding/import-ui,profile/profile-settings,priority/priority-ui-info-field-task-2,journey/journey-ui-sub,journey/journey-ui-edit}.js`

## Changelog line
- Erreurs : les échecs d’enregistrement, de synchronisation et de chargement ne sont plus une ligne de texte dans la barre d’état, mais le panneau d’erreur avec Réessayer, Copier les détails et Ignorer.

## Retro
- **Duration:** 20 min
- **Verified how:** `npm run check`, `npm run test:unit` (2479 pass). The toast look was rendered in the previous task; nothing new was looked at in a browser here.
- **Wasted time on:** nothing.
- **Faster next time:** a fake-Trello switch that makes writes fail, to see each view's toast.
- **Perfect?** no: no real failing save was triggered in any view.
- **Follow-up:** offline on bluelist.io, edit a card in Tableau, Kanban, Gantt, Mindmap and a document, and check one panel appears with Réessayer where offered.
