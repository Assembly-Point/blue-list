# Fatal error as an icon, dismissible
## Asked
Show the serious error as an icon; closing it stops it from coming back.
## Plan
- [x] icon first, panel on click
- [x] Fermer (and toast ×) remembered in localStorage
- [x] test, browser check
## Decisions
- Dismissal is per message, this browser only, console still logs it.
## Files touched
- components/shared/error-panel.js, test/error-panel.test.js, CHANGELOG.md
## Changelog line
L'erreur grave s'affiche en icône; une erreur fermée ne revient plus.
## Retro
- Duration: 10 min
- Verified how: unit tests, browser pane (icon, panel, Fermer, reload)
- Wasted time on: waiting for another session's edit of the same file
- Perfect? yes
