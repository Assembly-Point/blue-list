# Automations as node workflows
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-16 15:50

## Asked
Automations become workflows of nodes with inputs and outputs, following the vvd-photo-metadata Studio.

## Plan
- [x] graph model, node registry, editor on GraphCanvas, tests, changelog, main

## Decisions
- Same graph JSON shape as the Studio (nodes, edges with port names, typed ports). Old rules are converted on load.

## Retro
- **Verified how:** unit tests (2298), browser at 375 and 1280 px (drag, wire, delete, undo, simulate). Light mode and signed-in /app not looked at.
- **Perfect?** no: still a concept, no backend. No groups, bypass or live run as in the Studio.
