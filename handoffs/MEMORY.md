# Lessons

Mistakes earlier agents already paid for, grouped by topic, newest first. Read the topic you are about to touch.
Add one line only for something new: `YYYY-MM-DD <agent>: what went wrong, what to do instead.`
A lesson seen three times moves into the "This project" section of AGENTS.md (or into a script that prevents it) and leaves this file.

## General
2026-12-19 claude: a `ti-*` icon missing from `scripts/icons.map.json` silently draws as the tag glyph (that was the "share looks like a label" bug). Add it to the map and run `npm run icons` with `VVD_ICONS` pointing at an up-to-date vvd-icons checkout; `test/vvd-icons.test.js` now fails on a missing one.
2026-12-18 claude: Python text-mode writes on Windows turn a file to CRLF; merged with `merge=union` that duplicated all of CHANGELOG.md. Write with the Edit tool or `newline=''`, and check `git diff --stat` for whole-file changes before a commit.
2026-12-18 claude: `inert` on a preloaded iframe does not stop the page inside it from calling focus(): test focus with `e2e/focus-preload.js` after touching view-stack.js or a view's boot.
2026-12-18 claude: a layout shift on load comes from something added after first paint (lazy script, async provider read, docked list). Measure it with a PerformanceObserver on the fake Trello (`npm run test:pw:serve`), then reserve the space or use `visibility: hidden` until ready.
2026-12-18 claude: `scripts/dev-server.js` live reload watches the whole repo, `tmp/` included: a log or screenshot written there reloads the page in a loop. Write them outside the repo while the server runs.
2026-12-18 claude: an SVG inlined in a page shares its `<style>` class names and keyframes with every other inline SVG, and a CSS `transform` animation replaces the element's `transform` attribute: prefix the names per file and animate a wrapping `<g>`.
2026-12-18 claude: a row whose click handler redraws the list never gets `dblclick` (the two clicks hit different nodes): count the clicks in the click handler, and test double-click in a browser.
2026-12-16 claude: /app views run inside frames (view-stack.js); any link that leaves for an OAuth or external page needs `target="_top"` or a popup.
2026-12-16 claude: `wrangler dev` replaces the request host (URL, Host and mf-original-hostname) with the route's host, so a "localhost only" check never passes; run it with `--local-upstream localhost:8787`.
2026-12-16 claude: `workers/trello-sheet-sync/src/work/store.js` imports `cloudflare:workers` and cannot be loaded by node tests: keep logic in plain modules (native.js, google.js) and test those with an in-memory store.
2026-12-16 claude: a redaction hook rewrites written lines that assign *_KEY / TOKEN / token: values into placeholders: use other names and grep the file after writing.
