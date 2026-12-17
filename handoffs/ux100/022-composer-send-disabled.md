# composer-send-disabled

- **Batch:** 03 (Assistant and composer)
- **Seen:** every page

## Asked
The send arrow looks active when the input is empty.

## Plan
- [x] Disable and dim it while empty; full accent only when there is text or an attachment.
- [ ] checked; committed; on `main`

## Files owned by the batch
`components/agent/*, components/shared/assistant-composer.js, assistant-dock*.*`

## Retro
- **Status:** done (already in `assistant-dock.css` `.ad-dock-send:disabled`; no change)
- **Changelog line:** Le bouton d’envoi reste estompé tant que la boîte est vide. 
