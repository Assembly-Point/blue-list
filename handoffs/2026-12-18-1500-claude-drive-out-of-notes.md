# Keep Drive imports out of Notes
## Asked
Drive files (sheets, docs, even audio) flooded Notes. "That's stupid."
## Plan
- [x] Notes hides imported files and their folder pages
- [x] Import only files with text (no audio, images, shortcuts)
- [x] Test, changelog
## Decisions
Reading: imports belong on the Drive page only. Notes no longer runs the sync (the Drive page does). Nothing deleted: already imported documents stay, hidden from Notes.
## Files touched
components/drive/drive-sync.js, notes.html, src/work/drive-import.js, test/drive-import.test.js, CHANGELOG.md.
## Changelog line
Notes : les fichiers importés de Google Drive n'apparaissent plus dans les notes.
## Retro
Verified how: unit tests, npm run check. Not looked at in a browser. Perfect? no. Follow-up: OPEN.md (clean old imports).
