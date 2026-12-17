## Asked
Make loading and page switching much faster (maybe like a single page app).
## Plan
- [x] Measure: ~170 scripts and ~30 stylesheets per page, 3.4 MB
- [x] Bundle per page in dist/ (scripts/bundle-site.js), immutable cache
- [x] /app and demo: preload a view on hover, warm Dashboard/Table/Gantt/Kanban when idle
- [x] Inside Trello: prefetch the hovered view's bundles
## Decisions
- No SPA rewrite: view-stack.js already keeps views alive in /app; it now loads them ahead.
- Sources stay one file each; only dist/ is bundled. NO_BUNDLE=1 turns it off.
## Files touched
scripts/bundle-site.js, scripts/build-site.js, components/shared/view-stack.js, components/shared/assistant-dock-boot.js, workers/trello-sheet-sync/src/work/index.js, test/bundle-site.test.js
## Changelog line
L’application s’ouvre beaucoup plus vite, et passer d’une page à l’autre est presque instantané.
## Retro
- Duration: about 20 min
- Verified how: npm run check, test:unit, built demo in the browser pane (switch 1 ms warm, 20 to 870 ms cold)
- Wasted time on: heredoc patch ate regex backslashes
- Faster next time: edit regexes with the Edit tool
- Perfect? no
- Follow-up: Trello prefetch path not run inside Trello
