# Gantt: smooth expand and collapse

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-18
- **Finished at:** 2026-12-18

## Asked
"Do Gantt": opening or closing a group glides the rows below and fades the new rows in, with the shared `Flip` helper.

## Plan
- [x] `data-row-key` on every row of both panes (`l:<id>` labels, `r:<id>` timeline, sections included)
- [x] `renderChart({ flip: true })` captures first, plays last; `toggleExpand` passes it
- [x] `Flip.play(..., { enter: true })`: rows that were not there fade in (off by default)
- [x] browser check, changelog line

## Decisions
- Both panes share one group so label and timeline rows move together.
- Collapsed rows cannot be animated out (they are gone from the new DOM): the rows below slide up into the gap.
- Other `renderChart` calls (zoom, filters, drags) stay instant.

## Files touched
- `components/gantt/gantt-ui-chart.js`, `components/gantt/gantt-ui-project.js`, `components/shared/flip.js`, `sandbox/e2e/gantt.html`, `CHANGELOG.md`, `handoffs/OPEN.md`

## Changelog line
Gantt : quand on ouvre ou ferme un groupe, les lignes glissent doucement et les nouvelles lignes apparaissent en fondu.

## Retro
- **Duration:** about 15 minutes.
- **Verified how:** real Gantt page on the fake Trello in headless Chromium: collapse (16 row moves), expand (16 moves, 12 fades), all settle; one mid-collapse screenshot looked at. Task-level twists, phone width and reduced motion not exercised.
- **Wasted time on:** nothing.
- **Faster next time:** none.
- **Perfect?** no: a collapsing group's rows vanish at once (brief gap that closes) instead of fading out.
- **Follow-up:** `OPEN.md` lists what still jumps (Docs list, Keep, Mindmap, Kanban project shells).
