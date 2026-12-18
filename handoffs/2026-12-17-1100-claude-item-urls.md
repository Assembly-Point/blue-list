# Address follows the opened item

## Asked
The app URL always changes with the opened note, document, task, etc., with id and readable slug.

## Plan
- [x] components/shared/item-url.js (?task|doc|note|entity|goal|chat|popup=<slug>_<id>)
- [x] Wire views, restore on reload
- [x] Tests, check, browser pass

## Decisions
Query parameters (static pages), replaceState (no extra history entries). Links to other views drop item parameters.

## Files touched
item-url.js, task-focus.js, view-tabs.js, gantt, table, dashboard, kanban, calendar, mindmap, journey, docs, keep, entities, agent chat, pages, test/item-url.test.js

## Retro
Verified how: unit tests, npm run check, demo build in the browser (table, kanban, gantt, mindmap, journey, docs, notes, entities, popup). Calendar and Assistant conversations not opened.
Perfect? no
Follow-up: see OPEN.md.
