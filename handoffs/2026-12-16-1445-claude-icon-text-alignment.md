# Icons aligned with their text
- **Agent:** none yet (written by claude, Sonnet 5.5; implementation not started)
- **Asked at:** 2026-12-16 14:44 (local)
- **Finished at:**

## Asked
The icons of the "Heure…" (calendar) and "Estimer…" (clock) chips sit lower than their text. Fix, and make icons always align with their text, everywhere.

## Plan
- [ ] reproduce and measure icon box vs text box on both chips
- [ ] fix once in shared CSS (likely `.ti` baseline offset in a flex chip), not per chip
- [ ] check the other icon + text pairs: Tableau, Gantt, Kanban, Mindmap, Documents, menus, panel
- [ ] changelog, `npm run check`, browser pane zoomed, light and dark, on `main`

## Decisions
- Cause not verified. Candidate: `.ti { vertical-align: -0.125em; line-height: 1 }` in `components/shared/vvd-icons.generated.css` (generated file: change its source).

## Pointers
- `components/dashboard/dashboard-ui-project.js` ~l.200-222 (`menuChip`, estimate chip); `today-ui-start.js` ~l.264 (hour chip)
- `components/dashboard/dashboard-ui.css` ~l.135 (`.db-chip`, already `inline-flex; align-items: center`)
- Related: `2026-12-16-1443-claude-standardize-add-buttons.md`

## Changelog line
Suggested: "Les icônes sont alignées avec leur texte."

## Retro
- **Skipped (2026-12-17):** cause not verified. The plan starts with measuring icon vs text boxes in a browser pane, which was not available for this run.
