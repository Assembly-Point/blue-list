# Documents sidebar: fully customizable

- **Agent:** claude (Opus)
- **Asked at:** 2026-12-18 00:38
- **Finished at:** 2026-12-18 00:45

## Asked
Make the Documents left panel fully customizable: create folders, documents and anything else right in it. Reading taken: arrange items in any order by drag (kept for the board), rename and reorder the sections, and a `+` create menu (document, checklist, table, folder, sub-document) on every folder, document and section.

## Plan
- [x] model: `order` (custom rank) and `layout` (section order and names) in the folder index, `manual` sort, `childKeys` / `placeInOrder`
- [x] tests for the model in `test/docs-folders.test.js`
- [x] UI: drag before/after any row (doc or folder) sets the custom order and switches to it
- [x] UI: `+` create menu on folder rows, document rows and section heads; shared create items in folder/doc menus
- [x] UI: section menu (rename, move up/down, create here)
- [x] changelog line, docs guide en/fr
- [x] checks pass; look at it in a browser; merged to `main`

## Decisions
- Custom order lives in the board's folder index (shared), the sort choice stays personal; dragging an item switches the sort to "Ordre manuel".
- New items without a rank show first in their container so they appear at once.
- A document placed at the root still shows under Notes (loose documents are the notes); folders under Documents. Kept that rule.
- New part `docs-ui-arrange.js` because `docs-ui-folder.js` is near the 1500-line limit; `placeBeside` replaced by `placeItem`.

## Files touched
- `components/docs/docs-model-html-folders.js`, `components/docs/docs-ui-arrange.js` (new), `docs-ui-folder.js`, `docs-ui.js`, `docs-ui.parts.json`, `docs-task.css`
- `docs.html`, `drive.html`, `sandbox/e2e/docs.html`, `test/docs-folders.test.js`, `docs/guide/{en,fr}/documents.md`, `CHANGELOG.md`

## Changelog line
Documents : le panneau de gauche s’organise à votre façon (`+` partout, glisser pour placer, sections renommées et déplacées).

## Retro
- **Duration:** about 7 min (by the clock).
- **Verified how:** unit tests (docs-folders, full suite); one Playwright run against the fake Trello at 1280 and 390 px: create menu, checklist in a folder, section moved up, drag to a folder's top edge switched to manual order.
- **Wasted time on:** missing deps: Playwright needed `executablePath` for the preinstalled Chromium.
- **Faster next time:** nothing notable.
- **Perfect?** no: dragging a document beside a root folder sends it to Notes (rule kept); dark theme not looked at; no keyboard way to reorder.
- **Follow-up:** decide whether root documents may sit in the Documents section (see OPEN.md).
