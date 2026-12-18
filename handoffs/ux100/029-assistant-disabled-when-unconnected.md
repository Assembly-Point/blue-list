# assistant-disabled-when-unconnected

- **Batch:** 03 (Assistant and composer)
- **Seen:** Assistant unconnected

## Asked
Typing and sending without a connected model gives no clear result.

## Plan
- [x] On send while unconnected, show the connect state and keep the typed text (never discard input).
- [ ] checked; committed; on `main`

## Files owned by the batch
`components/agent/*, components/shared/assistant-composer.js, assistant-dock*.*`

## Retro
- **Status:** done for the dock (`assistant-dock.js` checks the provider before sending and restores the text). The Assistant page chat (`agent-ui-chat.js`) still sends its own way: not changed here.
- **Changelog line:** Envoyer sans modèle connecté garde le texte et indique qu’il faut connecter un modèle. 
