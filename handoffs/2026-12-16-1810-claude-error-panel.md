# Global error panel
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-16 18:05 (local)
- **Finished at:** 2026-12-16 18:15

## Asked
Surface every error to the user and the console; fatal ones in a big centered panel with a "Copy error details" button for an AI.

## Plan
- [x] components/shared/error-panel.js (TpErrors: toast, fatal panel, copy)
- [x] debug-log.js loads it, so every page gets it without editing HTML
- [x] test, browser check
- [x] changelog line; checks pass; on main

## Decisions
- Fatal = error before page load, a script failing to load, or TpErrors.fatal(). Later uncaught errors and rejected promises are toasts.
- Loaded from debug-log.js (already on every page) to avoid touching other sessions' dirty HTML files.

## Files touched
- `components/shared/error-panel.js`, `components/shared/debug-log.js`, `test/error-panel.test.js`, `CHANGELOG.md`

## Changelog line
Une erreur s'affiche maintenant à l'écran (bulle, ou grand panneau si grave) avec un bouton pour copier les détails à une IA.

## Retro
- **Duration:** 10
- **Verified how:** tests (error-panel, debug-log), one render (tmp/error-panel.png)
- **Wasted time on:** nothing
- **Faster next time:** n/a
- **Perfect?** yes; French wording to be checked by a native speaker.
