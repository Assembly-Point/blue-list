# Calendar drag: outlined landing spot and glide

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-18
- **Finished at:** 2026-12-18

## Asked
When dragging a calendar task, show where it will land: outlined drop spot, the task follows the pointer, release glides it to its end spot, Escape glides it back. Also survey other places for smooth animations (reordering rows, columns).

## Plan
- [x] outlined landing bar in the grid (month weeks, all-day strip), outlined block in the hours
- [x] floating copy of the task follows the pointer (move mode only)
- [x] release: glide into the outline, then apply the change; Escape: glide back, change nothing
- [x] reduced motion: no glide, same result
- [x] changelog line
- [x] survey of other animation spots (reported in chat, not built)

## Decisions
- The change is applied after the glide ends (`settling` keeps the grid from redrawing meanwhile), so the item never pops.
- Landing bar uses the first free lane of each week row, so it never covers another item.
- Floating tag with the date label removed: the outline shows the days itself.
- Web Animations API (no new CSS keyframes); 200 ms.

## Files touched
- `components/calendar/calendar-drag.js`, `components/calendar/calendar-ui.css`, `CHANGELOG.md`

## Changelog line
Calendrier : en glissant une tâche, elle suit le curseur et sa destination est contournée...

## Retro
- **Duration:** about 40 minutes.
- **Verified how:** headless Chromium on a harness with the real model, grid, drag code and CSS: month and week views, release and Escape paths, screenshots looked at. Not run in the full page, touch (hold to drag) not tried.
- **Wasted time on:** other (harness items outside the visible week).
- **Faster next time:** none.
- **Perfect?** no: Escape glide-back and touch hold not checked in the real page.
- **Follow-up:** try it on the deployed Calendar at phone width.
