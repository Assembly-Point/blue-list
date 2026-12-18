# Assistant and task panel fixes

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-18 20:00 (local)
- **Finished at:** 2026-12-18 21:15

## Asked
Scout 9 findings 1-5, 7, 8 (6 belongs to the documents implementer).

## Plan
- [x] 1 card-entities in table and gantt (only pages missing it) + check-structure rule
- [x] 2 Escape closes one layer, focus returns to the opener (menus and panel)
- [x] 3/4 not-connected: neutral line with Connecter in the dock; composer truly hidden on the assistant page
- [x] 5 server errors: plain sentence, no raw HTML or JSON
- [x] 7 inline description editor, Documents behind an icon
- [x] 8 investigated, not the sheet: left to shell implementer
- [x] changelog, checks, landed

## Decisions
- Dock without AI cannot create tasks (throws before AI.run), so nothing to keep working.
- Connecter button keeps focus on mousedown: the dock folds on blur on phones and the tap missed.
- Inline description is a plain Markdown textarea, saved with TableTrello.saveDesc.

## Files touched
table.html, gantt.html, scripts/check-structure.js, task-focus.js, context-menu-core-agent.js, assistant-dock.js/.css, assistant-chat-composer.css, error-panel.js, card-quick.js/.css, tests.

## Changelog line
Four lines at the top of 2026-12-18.

## Retro
- **Duration:** about 75 min.
- **Verified how:** browser at 1280 and 390 (screenshots read), unit tests for Escape and error panel.
- **Wasted time on:** other (CRLF in CHANGELOG.md blocked land.mjs; converted to LF).
- **Faster next time:** use Edit, not python text mode, to keep line endings.
- **Perfect?** no: finding 8 (header breadcrumb overlaps the Se connecter pill at 390) not fixed.
- **Follow-up:** see OPEN.md.
