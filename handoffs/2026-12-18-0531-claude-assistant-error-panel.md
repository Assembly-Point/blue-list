# Assistant error panel

- **Agent:** claude
- **Asked at:** 2026-12-18 05:10 (container time, UTC)
- **Finished at:** 2026-12-18 05:35

## Asked
Make the assistant's error row (red text, "Copier les détails", "Changer de fournisseur", "Réessayer" in three sizes) one panel that says what went wrong, how to fix it with one fix button, then retry, copy details and ignore, with every button the same size.

## Plan
- [x] `TpErrors.explain(text)`: cause, fix and fix action for credits, refused key, unreachable provider, busy provider, unknown
- [x] `TpErrors.card(text, opts)`: the panel, one button class (32 px high) for all actions
- [x] Assistant chat uses it (`appendChatError`), the old three loose buttons are gone
- [x] Dock (open) uses it too, with copy and ignore
- [x] changelog line
- [x] checks pass; committed; on `main`

## Decisions
- Panel lives in `components/shared/error-panel.js` (already loaded on every page), so no new script file to add to pages.
- The single primary button is the fix: provider settings for credits and refused key, retry otherwise. Retry is not shown twice.
- Dock: no fix or retry button there (the draft goes back in the box, and the dock has no provider settings entry), only copy and ignore. Folded dock keeps its one-line row.
- The provider's own wording is shown dimmed only where it adds something (refused key, busy).

## Files touched
- `components/shared/error-panel.js`, `components/shared/assistant-dock.js`
- `components/agent/agent-ui-suggestion.js`, `agent-ui-turn.js`, `agent-ui-listen.js`
- `test/error-panel.test.js`

## Changelog line
- Assistant : une erreur s’affiche dans un seul panneau qui dit ce qui s’est passé, comment corriger avec un bouton, puis Réessayer, Copier les détails et Ignorer.

## Retro
- **Duration:** 25 min
- **Verified how:** unit tests (`test/error-panel.test.js`, `test/assistant-dock.test.js`), `npm run check`, one render of the panel alone with the app's CSS at 900 px dark and light and 375 px dark (all buttons 32 px / 13 px).
- **Wasted time on:** nothing.
- **Faster next time:** a gym page entry for the error panel would replace the throwaway harness.
- **Perfect?** no: not seen inside the live assistant chat or the dock with a real provider failure.
- **Follow-up:** on bluelist.io, send a message with an out-of-credit or wrong key and check the panel in the Assistant page and in the open dock.
