# Notification bell
## Asked
Fatal errors and new versions top right by the save icons, behind a bell (dim when empty), Facebook style.
## Plan
- [x] components/shared/notices.js, fed by error-panel.js and version.js
- [x] Round grey header buttons
## Decisions
No header (Trello pages): error icon and update card moved top right. Non-fatal toasts unchanged.
## Files touched
notices.js, debug-log.js, error-panel.js, version.js, work-account.js, work-saves.js, test/notices.test.js
## Changelog line
Cloche de notifications en haut à droite.
## Retro
Verified how: npm run check, test:unit, static harness in browser pane (dark, desktop). Not checked: light, phone, live /app.
Perfect? no (light and phone not looked at)
