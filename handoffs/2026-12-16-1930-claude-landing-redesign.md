# Landing page redesign
## Asked
Make the landing page much nicer, from an HTML mockup (Blueberry SaaS style).
## Plan
- [x] Rewrite index.html with its own CSS and JS, keep connector redirect, OpenGraph, FR/EN
- [x] Check desktop, phone, dark
## Decisions
- Took the mockup's structure, with real views only (no Calendar), real brand icon.
- Left out the contact form (no backend) and Blue Berry / Blue Moon names (new product claims).
## Files touched
index.html, components/landing/landing-page.{css,js}, removed landing-scene.js and landing-pylon.js, CHANGELOG.md
## Changelog line
Nouvelle page d'accueil de bluelist.io.
## Retro
- Duration: ~10 min
- Verified how: check, unit tests, Playwright screenshots (Chrome) of 5 views at 1280 light/dark and 375
- Wasted time on: nothing notable
- Faster next time: -
- Perfect? no
- Follow-up: contact address (OPEN.md)
