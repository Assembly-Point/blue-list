# Mindmap wires go around cards
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-16 14:20

## Asked
Route the Mindmap wires around cards, like Parcours.

## Plan
- [x] use GraphRoute in `positionEdge`; re-route all wires after a drag
- [x] changelog line
- [x] checks pass; committed; on `main`

## Decisions
- While dragging only the moved cards' wires follow; all re-route on release.

## Files touched
- `components/mindmap/mindmap-ui-node.js`, `mindmap-ui-group.js`, `mindmap.html`, `sandbox/e2e/mindmap.html`

## Changelog line
Mindmap : les liens contournent aussi les cartes.

## Retro
- **Verified how:** unit tests, `npm run check`, before/after render of the Mindmap sandbox. Dragging not tried.
- **Wasted time on:** nothing
- **Perfect?** no: routed wires can share a channel.
- **Follow-up:** none
