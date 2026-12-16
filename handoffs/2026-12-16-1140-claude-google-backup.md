## Asked
Google save page: ugly, makes no sense, should be continuous. Also: get rid of "Google hasn't verified this app".
## Plan
- [x] Always-on autosave, retry forever
- [x] New page
- [x] Drop include_granted_scopes, add privacy page
## Decisions
Drive copy and autosave are no longer switches; the Sheet is the only option.
## Files touched
workers/trello-sheet-sync/src/work/{store,app,auth}.js, components/work/backup*, backup.html, privacy.html, index.html, landing-story.css, test/app-store.test.js
## Changelog line
Sauvegarde Google continue; page Confidentialite.
## Retro
Verified how: npm run check, test:unit, preview with mocked API (not real Google).
Perfect? no
Follow-up: Google Cloud Console steps (OPEN.md).
