# Right-click a person to set their role on the task
- **Agent:** none yet (written by claude, Sonnet 5.5; implementation not started)
- **Asked at:** 2026-12-16 14:40 (local)
- **Finished at:**

## Asked
Right-clicking a person (in the task panel's people picker or chip) lets me set that person's role for this task. Screenshot: today the right-click opens the card's action menu ("Trier: Archiver, Accepter...") on top of the people picker, which is wrong.

## Plan
- [ ] `contextmenu` on each person row of the picker and on each person chip in the panel: stop propagation, open a role menu (checkable roles, "new role" entry) instead of the card menu
- [ ] roles go through the existing `memberRoles` / role catalog; no second model
- [ ] same menu wherever a person shows (Tableau, Gantt, Kanban, Mindmap, Documents); say which were skipped
- [ ] changelog line, `npm run check`, `npm run test:unit`, look in browser pane, on `main`

## Decisions
- Do together with `2026-12-16-1443-claude-person-rich-roles.md` (same data, same menu).

## Pointers
- `components/shared/card-entities.js`: `pickerPopover` (~l.203), people picker (~l.384)
- `components/dashboard/triage-ui.js`: `entity()` chips (~l.944)
- `components/priority/priority-ui-info-field-picker.js`: `renderMemberRolesPicker`, `addRoleToMember` (~l.757-989)
- `components/shared/context-menu-*.js`: shared menu

## Changelog line
Suggested: "Clic droit sur une personne pour choisir son rôle dans la tâche."

## Retro
- **Skipped (2026-12-17):** not started. Needs the same menu in five views and a pass through the picker and context-menu code; too large for this run. Do it with person-rich-roles.
