# Assistant box checked on every page
- **Agent:** claude (Sonnet 5.5)

## Asked
Check the new assistant box on all views.

## Plan
- [x] 12 pages, light/dark, desktop/phone (Playwright with Edge on fake Trello)
- [x] fix: on phones the fixed box covered the bottom bar (boot pages)

## Files touched
`components/shared/assistant-dock.css`, `?v=dock-10` pages, `CHANGELOG.md`

## Changelog line
Sur téléphone, la boîte de l'assistant ne cache plus la barre du bas.

## Retro
- **Verified how:** 48 screenshots plus measured gap, chip overflow, model menu in view.
- **Wasted time on:** nothing notable.
- **Faster next time:** measure all pages with a script from the start.
- **Perfect?** yes
- **Follow-up:** none
