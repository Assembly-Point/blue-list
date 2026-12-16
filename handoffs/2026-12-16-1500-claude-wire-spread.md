# Overlapping wires step apart
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-16 14:45

## Asked
Wires running on top of each other should lightly avoid each other (Parcours and Mindmap).

## Plan
- [x] `GraphRoute.spread`, used by both views
- [x] changelog line
- [x] tests and check pass; committed; on `main`

## Decisions
- Only squared (routed) wires move; curves and tree trunks keep their place. Gap 8 px, never more than 10 px aside.

## Files touched
- `components/shared/graph-route.js`, `graph-canvas.js`, journey and mindmap UI parts, their pages, `test/graph-route.test.js`

## Changelog line
Parcours et Mindmap : les liens superposés s’écartent un peu pour être plus faciles à suivre.

## Retro
- **Verified how:** unit tests, `npm run check`, before/after render of both sandboxes. Dragging not tried.
- **Wasted time on:** flaky tool: a long heredoc was cut off.
- **Perfect?** no: two curves between the same cards can still overlap.
- **Follow-up:** none
