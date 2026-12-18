# Console page in Avancé
## Asked
In Advanced, a Console showing the app's output logs.
## Plan
- [x] Capture console.* + uncaught errors in debug-log.js (shared localStorage ring buffer, 400 lines)
- [x] console.html + components/console (filter Tout/Avertissements/Erreurs, Copier, Effacer, live)
- [x] Wire view-tabs, skeleton, view-stack, test
## Decisions
- Capture lives in debug-log.js (already on every Trello page) instead of a new script on each page.
- Buffer is per origin, so lines from all views show together.
## Files touched
debug-log.js, console.html, components/console/*, view-tabs.js, skeleton.js, view-stack.js, card-fields test, CHANGELOG.
## Changelog line
Page Console dans Avancé.
## Retro
Verified: check, unit tests, browser pane. Perfect? yes unless pages without debug-log.js matter (profile, status).
