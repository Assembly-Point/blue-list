# Expandable "Personnes" with multiple people and rich roles
- **Agent:** none yet (written by claude, Sonnet 5.5; implementation not started)
- **Asked at:** 2026-12-16 14:41 (local)
- **Finished at:**

## Asked
The panel's "Personnes" property expands (like "Sous-tâches") so several people can be assigned, each with rich roles such as "Demandeur" (who asked for the task) and "Contributeur".

## Plan
- [ ] chevron on "Personnes"; expanded: one row per person (avatar, name, roles, remove) aligned in columns, plus "add a person"
- [ ] roles settable inline per row; several people per task, several roles per person
- [ ] add built-in roles Demandeur, Contributeur (keep the existing ones); "rich" = label, icon, colour, one-line description, editable in the board catalog
- [ ] assistant context and `set_member_roles` know the new roles
- [ ] unit tests for catalog and saved map; changelog; `npm run check`; `npm run test:unit`; browser pane at narrow width; on `main`

## Decisions
- "Rich roles" read as above; confirm only if a role needs more (permissions, notifications).
- Open: whether to suggest "Responsable" too (not asked).

## Pointers
- Storage already exists: per-card `memberRoles` (`priority-trello-board-card-board.js` ~l.522), catalog in `priority-ui-catalogs-member.js` ~l.664 (built-ins are video roles only)
- Panel rows: `components/dashboard/triage-ui.js` ~l.940-966 (also used by `components/shared/task-panel.js`); copy the Sous-tâches expand behaviour
- Related: `2026-12-16-1443-claude-person-role-context-menu.md`

## Changelog line
Suggested: "Personnes : plusieurs personnes par tâche, avec des rôles (Demandeur, Contributeur...)."

## Retro
- **Skipped (2026-12-17):** not started. Multi-person expandable row, rich-role model and assistant/`set_member_roles` changes span several files and need the open role question answered first.
