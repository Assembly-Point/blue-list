# Logo with a non-white checkmark
- **Status:** done
- **Agent:** claude (Haiku 5.5)
- **Asked at:** 2026-12-17
- **Finished at:** 2026-12-17

## Asked
Use the new logo version (the check is not white) everywhere, as SVG, PNG and WebP.

## Plan
- [x] Redraw the blueberry mark from the uploaded logo in assets/icon.svg (check is a berry-coloured cut-out)
- [x] Extend scripts/render-brand.js to write assets/icon.webp
- [x] Re-render icon.png, favicon.ico, apple-touch-icon.png, og.png
- [x] Changelog line under 2026-12-17
- [x] Checks, commit, push branch, draft PR

## Decisions
- The mark is hand-traced, so the star is an approximation of the upload. The wordmark colours already match the upload.
- The renderer needs the Chromium binary at /opt/pw-browsers when the bundled Playwright browser is missing (run with an explicit executablePath).

## Files touched
- assets/icon.svg, assets/icon.png, assets/icon.webp, assets/apple-touch-icon.png, assets/og.png, favicon.ico
- scripts/render-brand.js, CHANGELOG.md

## Changelog line
Nouveau logo partout dans l'application : la coche est maintenant teintée de bleu (plus blanche), en SVG, PNG et WebP.

## Retro
- **Duration:** about 20 min.
- **Verified how:** npm run check; rendered og.png and read it.
- **Wasted time on:** the first renderer run without an explicit browser path.
- **Faster next time:** check the Chromium path before running render:brand.
- **Perfect?** no: hand-traced star, a human should compare it with the upload at small sizes.
- **Follow-up:** compare the favicon at 16 px and the Trello card icon.
