# Landscape phone: views get their rows back

- **Agent:** claude
- **Asked at:** 2026-12-18 01:14
- **Finished at:** 2026-12-18 02:20

## Asked
Alex sent a landscape iPhone screenshot of Gantt (no rows visible, composer over the toolbar, + over the avatar, "Tâch" cropped, raw "openai/gpt-5-mini" chip) and said "fix everything everywhere": every view, not only Gantt.

## Plan
- [x] Short touch screens (`(max-height: 500px) and (pointer: coarse)`): composer folds to its text field until focus, + button beside it, toolbars one swipeable row
- [x] Under 761 px: bottom bar icons only (40 px), thinner top bar, notch padding on the sides
- [x] Over 760 px (large phones): side panel starts as the icon rail unless the person chose, focus bar and the Dashboard's lone + strip hidden, 44 px top bar
- [x] Gantt: phone columns also in landscape, "Tâches" header keeps its word
- [x] Model chip: readable name ("GPT-5 mini"), also once the provider list loads; changed chips are told by colour, no blue outline
- [x] Looked at all views at 740x340, 844x390, 390x760, dark, composer focused
- [x] changelog line
- [x] npm run check, npm run test:unit (2466 pass)

## Decisions
- Kept the 760 px phone breakpoint (about 30 files use it); large landscape phones get the rail instead of the phone layout.
- Short-screen rules need touch, so a short desktop window keeps its wrapped toolbars.
- main gained a "more" panel for phone toolbars (page-toolbar.js) during this task: landscape phones use it too (its PHONE query), instead of my swipeable row.

## Files touched
- `components/shared/{mobile-nav,assistant-dock,page-toolbar,view-shell,side-nav}.css`, `components/shared/side-nav.js`
- `components/shared/assistant-dock-{prefs,settings}.js`, `test/assistant-dock-prefs.test.js`
- `components/gantt/gantt-table-look.css`, `CHANGELOG.md`

## Changelog line
Téléphone à l’horizontale : toutes les vues retrouvent leurs lignes (...).

## Retro
- **Duration:** about 65 minutes.
- **Verified how:** Playwright screenshots on the fake Trello (touch emulation), unit tests.
- **Wasted time on:** flaky tool: the project's pinned Playwright has no browser here; the preinstalled one works.
- **Faster next time:** start with a sheet of every view at the target size.
- **Perfect?** no: not seen on a real iPhone (Safari safe areas, dynamic toolbar); Playwright e2e suite not run.
- **Follow-up:** open bluelist.io in landscape on the iPhone, Gantt and Kanban.
