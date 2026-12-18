# composer-chip-labels

- **Batch:** 03 (Assistant and composer)
- **Seen:** every page

## Asked
Composer chips "Tout, Normal, 60 taches, Auto" do not say what they control until clicked.

## Plan
- [x] Add title and aria-label on each chip naming the setting (scope, speed, context size, model). No visible caption.
- [ ] checked; committed; on `main`

## Files owned by the batch
`components/agent/*, components/shared/assistant-composer.js, assistant-dock*.*`

## Retro
- **Status:** done (already in `assistant-dock-settings.js` paint(); verified in code, no change)
- **Changelog line:** Les réglages de l’assistant (outils, puissance, contexte, modèle) indiquent leur nom au survol et aux lecteurs d’écran. 
