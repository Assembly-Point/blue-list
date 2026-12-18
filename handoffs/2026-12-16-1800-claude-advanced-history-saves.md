# Historique and Sauvegardes in Avancé
## Asked
In Advanced, show history and saves.
## Plan
- [x] history.html + components/history (read-only merged list of per-view records)
- [x] saves.html reusing backup-ui.js and backup.css
- [x] Wire view-tabs, skeleton, view-stack, test, CHANGELOG
## Decisions
- History page is read only: undo needs each view's apply(), so it stays in each view's panel.
- Saves = the existing Google Drive backup page, embedded in the shell.
## Files touched
history.html, saves.html, components/history/*, view-tabs.js, skeleton.js, view-stack.js, card-fields test, CHANGELOG.
## Changelog line
Avancé : pages Historique et Sauvegardes.
## Retro
Verified: see reply. Perfect? no, history shows only this browser's records.
