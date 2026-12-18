# Left side panel
## Asked
App layout like the Google Cloud console: resizable left panel, search on top.
## Plan
- [x] side-nav.js/css wrapping ViewTabs.mount (wide screens only)
- [x] verify wide, collapsed, phone, dark
## Decisions
Phones keep the tab strip; task popup unchanged. Separate files: view-tabs.js had another session's uncommitted work.
## Files touched
components/shared/side-nav.{js,css}, test/side-nav.test.js, 11 pages, CHANGELOG.md
## Changelog line
Panneau à gauche redimensionnable avec la recherche en haut.
## Retro
Duration: 15 min. Verified how: fake Trello in browser pane, check, unit tests. Wasted time on: port 4300 taken by another session. Faster next time: launch config with its own port. Perfect? no (not tried in /app or inside real Trello). Follow-up: check account circle and history buttons in the panel once the view-stack work lands.
