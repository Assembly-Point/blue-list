# Mindmap: smooth re-layout

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-18
- **Finished at:** 2026-12-18

## Asked
"Do Mindmap": cards glide when the map is re-laid out, with their links following.

## Plan
- [x] `M.glideNodes(prev)` in `components/mindmap/mindmap-ui-node.js`: tween node x/y from the old positions, `positionAll()` each frame
- [x] `M.fit` glides alongside (computed on the final positions first, then the tween starts)
- [x] new nodes fade in (`M.fadeInNew`)
- [x] a press on the canvas snaps to the end; reduced motion or no `Flip`: no animation
- [x] browser check, changelog line

## Decisions
- Mindmap nodes are SVG groups with their own `transform` attribute, so the shared `Flip` (CSS transform) would replace it: this view tweens coordinates instead and only borrows `Flip.still()` (now exported).
- Only `rebuild({ relayout: true })` glides ("Réorganiser", layout toggle, show filters, search); other rebuilds keep nodes fixed and only fade new ones in.
- Capped at 150 moving nodes (each frame re-routes every link).
- Order matters: `fit()` measures final positions, so `glideNodes` returns a `begin` function that rewinds and starts after the fit.

## Files touched
- `components/mindmap/mindmap-ui-node.js`, `components/shared/flip.js` (exports `still`), `sandbox/e2e/mindmap.html`, `CHANGELOG.md`, `handoffs/OPEN.md`

## Changelog line
Mindmap : quand on réorganise la carte ou change la disposition, les cartes glissent à leur nouvelle place avec leurs liens, et les nouvelles cartes apparaissent en fondu.

## Retro
- **Duration:** about 30 minutes.
- **Verified how:** real Mindmap page on the fake Trello in headless Chromium: toggling "Hiérarchie" eases node positions smoothly over about 300 ms and settles; a press mid-glide snaps to the end and stays; mid-glide screenshot shows links attached. No page errors. Search typing, the fade of new nodes, phone width, large maps and reduced motion not exercised.
- **Wasted time on:** other (first interrupt test pressed on the assistant dock, not the canvas).
- **Faster next time:** none.
- **Perfect?** no: removed nodes vanish at once; frame cost on large maps was not measured.
- **Follow-up:** Kanban project headers (moveProject) still jump (see `OPEN.md`).
