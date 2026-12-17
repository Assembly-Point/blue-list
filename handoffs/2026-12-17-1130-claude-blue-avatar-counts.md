# Blue rename, avatar page, sidebar counts
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-17

## Asked
Say « Demander à Blue », add /brand/avatar (a blueberry), and show counts like (3)/(0) in the sidebar on hover or with a global filter, zero grayed.

## Plan
- [x] rename placeholder
- [x] brand/avatar page, linked from /brand
- [x] counts: view-tabs.showSection stores and paints them; keep-ui feeds Notes
- [x] changelog, checks, one render

## Decisions
- "Global filter" = isolation (project/person/entity).
- Counts cover the Dashboard and Notes sub-sections (the only lists); cached in localStorage `bluelist.navCounts` so other pages show the last value.
- Views (Table, Gantt, Kanban, Mindmap, Documents) get no number.

## Files touched
- `brand/avatar/index.html`, `brand/index.html`, `components/shared/view-tabs.js`, `components/shared/side-nav.css`, `components/keep/keep-ui.js`, `components/agent/assistant-welcome.js`

## Changelog line
Two lines under 2026-12-17.

## Retro
- **Verified how:** check, unit tests, browser renders (demo Notes, /brand/avatar).
- **Wasted time on:** demo server build racing another session's dist.
- **Perfect?** no: counts off the owning page are the last seen ones; filtered state not looked at.
