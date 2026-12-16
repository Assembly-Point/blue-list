# Parcours wires go around cards
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-16 13:50
- **Finished at:** 2026-12-16 14:10

## Asked
Node lines should not cross boxes (screenshot of the Parcours map).

## Plan
- [x] route wires around cards (`graph-route.js`)
- [x] changelog line
- [x] tests and check pass; committed; on `main`

## Decisions
- A wire stays curved unless it crosses a card; then it takes a square path (A*) from any side.
- Mindmap not changed: radial layout, routing there would change its look. Tree connectors unchanged.

## Files touched
- `components/shared/graph-route.js`, `graph-canvas.js`, `components/journey/journey-ui-sub.js`
- `journey.html`, `sandbox/e2e/journey.html`, `test/graph-route.test.js`

## Changelog line
Parcours : les liens contournent les cartes au lieu de passer à travers.

## Retro
- **Duration:** 20
- **Verified how:** unit tests, `npm run check`, before/after render of the Parcours sandbox. Dragging not tried.
- **Wasted time on:** wide search (screenshot came from another repo's session).
- **Faster next time:** name the view in the request.
- **Perfect?** no: several routed wires can share one channel; Mindmap not routed.
- **Follow-up:** decide whether Mindmap should route too.
