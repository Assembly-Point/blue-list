# Docs match the app

## Asked
bluelist.io/docs should follow the app style (logotype, language switcher), reuse components, side menu icons.

## Plan
- [x] Shell, wordmark, icons, FR/EN switch in scripts/build-docs.js + docsite.css
- [x] Extract .tp-lang into components/shared/lang-switch.css (config.html + docs)
- [x] Check in Chrome: dark, light, phone

## Files touched
scripts/build-docs.js, components/docsite/docsite.css, components/shared/lang-switch.css, components/shared/landing-guide.css, CHANGELOG.md

## Retro
Verified how: build-site, screenshots (no 404s), npm run check, unit tests (2337 pass).
Perfect? yes. Follow-up: none.
