# Link preview (Open Graph) with the blueberry
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-16 12:43
- **Finished at:** 2026-12-16 12:52

## Asked
Make shared links (Messenger etc.) show a nice description and the real blueberry icon.

## Plan
- [x] og/twitter tags on public pages; new assets/og.png and apple-touch-icon.png (scripts/render-og.js)
- [x] /app sign-in page: same tags, blueberry, 200 for preview crawlers only
- [x] changelog line, check and unit tests, on `main`

## Decisions
- Preview image pointed at notes-512.png (the Notes lightbulb); replaced. notes-*.png left in place.
- People signed out still get 401 on /app; only preview crawlers get 200.

## Files touched
- index, welcome, changelog, roadmap, status, privacy, brand HTML; work/index.js; test/site-pages.test.js

## Changelog line
Un lien Blue List partagé (Messenger, etc.) montre maintenant le bleuet et une description claire.

## Retro
- **Duration:** 9 min.
- **Verified how:** unit tests, one local render of the card and sign-in page.
- **Wasted time on:** other (heredoc ate backslashes in a test regex).
- **Faster next time:** Write tool for scripts.
- **Perfect?** no: Messenger caches old previews; not checked in Facebook's debugger.
- **Follow-up:** "Scrape Again" at https://developers.facebook.com/tools/debug/
