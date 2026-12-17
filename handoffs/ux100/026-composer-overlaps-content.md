# composer-overlaps-content

- **Batch:** 03 (Assistant and composer)
- **Seen:** Statistics, Triage, Orchestrator 1440px

## Asked
The floating composer covers chart and card content, and the bottom of lists is unreachable.

## Plan
- [x] Add scroll padding equal to the composer height to every page that hosts the dock.
- [ ] checked; committed; on `main`

## Files owned by the batch
`components/agent/*, components/shared/assistant-composer.js, assistant-dock*.*`

## Retro
- **Status:** done (`--ad-dock-clear` = dock height + 16px, set on html in `assistant-dock.css`, used as body padding on pages with the fixed box and on the Settings column; in-flow board docks reserve their own space). Not checked in a browser: no server started in this batch.
- **Changelog line:** Les pages avec la boîte de l’assistant gardent une marge égale à sa hauteur plus 16 px, pour que la fin des listes reste accessible. 
