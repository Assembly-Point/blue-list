# Drive saves: folder, in Settings, first-visit offer

## Asked
Backup page inside Settings, saves as a folder of files and images, onboarding that explains where files go.

## Plan
- [x] drive-folder.js + incremental upload (30 files per run)
- [x] Settings section; /app/backup and /app/saves redirect
- [x] First-visit dialog (open app)

## Decisions
- "Blue List.json" stays as the only restore source; card files and images are readable copies.

## Files touched
workers/trello-sheet-sync/src/work/, settings.html, components/work/, view lists, tests

## Changelog line
Three French lines under 2026-12-16.

## Retro
- Duration: about 30 min
- Verified how: unit tests, structure check, local wrangler app in the browser pane with a fake Google client
- Wasted time on: truncated heredoc patch
- Faster next time: write patch scripts with Write
- Perfect? no
- Follow-up: connect a real Google account on bluelist.io and check the folder content.
