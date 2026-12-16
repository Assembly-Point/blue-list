# Parcours: nested subtasks
## Asked
Allow subtasks to have subtasks (screenshot: Parcours view).
## Plan
- [x] Model: flatten one nested level into checks (depth, parentItemId), indent, edges from the parent box
- [x] UI: nested menu actions via CompletionTrello checklist helpers, field under a subtask
- [x] Test + browser check on sandbox/e2e/journey.html
## Decisions
- One nesting level only: it is what the card data stores (addChecklistItem). Pause button hidden on nested boxes (no nested block in the data model).
- Nested field opens from the subtask menu; no resting "+" per subtask (less clutter).
## Files touched
components/journey/journey-model.js, journey-ui-sub.js, journey-ui-edit.js, test/journey-model.test.js, sandbox/e2e/journey.html
## Changelog line
Parcours : sous-tâches imbriquées.
## Retro
Verified: unit tests, structure check, browser (add + render). Not covered: other views already showed nested items (Triage, card panel); Gantt/Kanban/Mindmap unchanged.
Sandbox lacks CardFields, so the subtask menu throws there without a stub (pre-existing).
Perfect? yes
