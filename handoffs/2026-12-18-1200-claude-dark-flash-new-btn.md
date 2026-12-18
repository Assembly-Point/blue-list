# Dark flash on page switch, softer new-task button

## Asked
Stop the dark mode showing first when switching pages; make the top-left new task button smaller, softer, rounder.

## Plan
- [x] Boot script on 12 pages reads the forced mode (theme-mode) before the remembered color-mode
- [x] Theme.setMode('auto') drops the remembered color-mode
- [x] .sn-new restyled as a pill tinted from --tp-primary

## Decisions
Remembered color-mode stayed dark after a forced dark was switched back to auto, so every page painted dark first.

## Files touched
12 root *.html boot scripts, components/shared/theme.js, components/shared/side-nav.css, CHANGELOG.md

## Changelog line
Added (fr).

## Retro
Duration: short. Verified how: npm run check only; not looked at in a browser. Perfect? no. Follow-up: look at both changes in the browser pane (light, dark, collapsed nav).
