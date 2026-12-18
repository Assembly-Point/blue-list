# Dark / light switch top right

Asked: "add top right dark and light mode switch" (Alex, Blue List thread).

## Plan
- [x] Read theme.js, theme-picker.js, view-tabs.js (the shared top-right strip, `.vt-utils`)
- [x] Add a moon/sun button in `.vt-utils` of ViewTabs, which every page shows (Table, Gantt, Kanban, Mindmap, Documents...)
- [x] Changelog line (French)
- [ ] `npm run check`, `npm run test:unit`
- [ ] Look at it in the browser: wide and narrow, light and dark
- [ ] Commit, push to `claude/project-thread-qtj8rr`

## Decisions
- The button forces light or dark through `Theme.setMode`. Réglages keeps its Auto option. Clicking the button picks the opposite of the current look.
- Placed in the shared strip, not per view, so it is in every view at once. It sits just before the account chip.
- No new CSS: reuses `.vt-util`.
- Skipped the Trello-embedded pages that load no ViewTabs: they keep the settings picker only.

## Files touched
- components/shared/view-tabs.js
- CHANGELOG.md
- handoffs/2026-12-18-0213-claude-dark-light-switch.md

## Changelog line
Mode clair ou sombre : un interrupteur en haut à droite de chaque page.

## Retro
- Duration: in progress
- Verified how: (see checklist above)
- Wasted time on: (fill in)
- Faster next time: (fill in)
- Perfect? (fill in)
- Follow-up: (fill in)
