# Local saves in the Sauvegardes settings
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-16 13:58 (local)
- **Finished at:** 2026-12-16 14:10

## Asked
Make Settings > Sauvegardes also show the local saves (the copies kept in this browser).

## Plan
- [x] WorkSaves.localInfo() and a "Cet appareil" block with downloads
- [x] changelog line
- [x] checks pass; committed; on `main`

## Decisions
- "Local saves" read as the IndexedDB copies (board copy, unsent changes, replaced values).
- Download only: restoring from a local copy replaces the board and was not asked.
- Section renamed "Sauvegardes" since it is no longer Drive only.

## Files touched
- `components/work/backup-local.js` (new), `work-saves.js`, `backup.css`, `backup-ui.js`, `settings.html`, `components/shared/settings-index.js`

## Changelog line
Paramètres › Sauvegardes montre aussi les copies gardées sur cet appareil, avec téléchargement.

## Retro
- **Duration:** 12 minutes.
- **Verified how:** npm run check, test:unit (2269 pass), render against tmp/mock-app.js (desktop light, phone dark).
- **Wasted time on:** wide search (scan of all sibling repos).
- **Faster next time:** go to trello-priority-powerup for bluelist.io.
- **Perfect?** no: download buttons not clicked, not tried signed in on bluelist.io.
- **Follow-up:** none
