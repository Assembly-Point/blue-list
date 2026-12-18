# Drive folder import into Notes and a Drive page
## Asked
Sync Google Docs with Notes (import a folder), add a Drive page like Documents showing only the imported files.
## Plan
- [x] Read-only Drive routes and connection
- [x] Import/sync into documents, Drive page, Notes refresh
- [x] Tests, screenshots, docs
## Decisions
One way (Drive to Blue List). drive.readonly, because drive.file cannot read a folder's contents. Open app only.
## Files touched
components/drive/, drive.html, notes.html, view-tabs.js, view-stack.js, src/work/{drive-import,app,store,calendar-routes}.js, test/drive-import.test.js, docs.
## Changelog line
Nouvelle page Drive.
## Retro
Verified how: npm run check, test:unit, temporary Playwright spec with a fake Google (desktop, phone). Wasted time on: nothing notable. Perfect? no (never run against real Google). Follow-up: OPEN.md.
