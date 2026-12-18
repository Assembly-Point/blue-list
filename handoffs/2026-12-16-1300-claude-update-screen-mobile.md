# Update screen and language list on phones
## Asked
Update notice never taller than the screen (details scroll); sign-in FR/EN list opens top right, not bottom left.
## Plan
- [x] version.js: card capped to the visible area, list scrolls, compact when short
- [x] linear-pick.js: bottom sheet only where view-shell.css styles it
- [x] Screenshots 375x667, 667x375, 1280x800
## Decisions
App pages keep the phone bottom sheet.
## Files touched
components/shared/version.js, components/shared/linear-pick.js, CHANGELOG.md
## Changelog line
Two lines under 2026-12-16.
## Retro
Verified how: check, unit tests, Edge screenshots (not a real phone). Wasted: patch script vs CRLF. Perfect? yes. Follow-up: none.
