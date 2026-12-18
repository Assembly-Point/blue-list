# Mobile walk and due-date panel
## Asked
Use the mobile app, no hidden or unreachable content; make the échéance panel easier on phones.
## Plan
- [x] Phone audit of every page (fake Trello, 360px)
- [x] CardFields popovers as bottom sheets; due field in one column
- [x] Toolbars wrap, card-page assistant smaller, stray sub-tab links hidden
## Decisions
CSS only, under 600px. Gantt name column left alone (splitter).
## Files touched
card-fields.css, mobile-nav.css, trello-theme.css, view-tabs.css, popup.html, CHANGELOG.md
## Changelog line
In CHANGELOG.md under 2026-12-16.
## Retro
Duration: about 25 min. Verified how: npm run check, test:unit, Playwright with Chrome at 360px. Wasted time on: fake board state changing between scripts. Faster next time: restart the fake server per run. Perfect? no.
Follow-up: not tried on a real phone; docked composer still takes about 130px on every view.
