# Onboarding
## Asked
First-launch onboarding to configure the app, reopenable from Avancé > Onboarding.
## Plan
- [x] onboarding.html + components/onboarding
- [x] first-run redirect in ViewTabs.mount, Avancé entry
- [x] unit test, browser pane check
## Decisions
Own page, not a modal. Flag `tp-onboarded` per browser, set when shown (no loop). Existing users see it once. Each control saves at once.
## Files touched
onboarding.html, components/onboarding/, view-tabs.js, skeleton.js, e2e/fixtures.js, tests, CHANGELOG.
## Retro
Duration: about 40 min. Verified how: npm run check, unit tests, fake Trello in the pane (desktop and phone). Wasted time on: Playwright hung twice. Faster next time: check in the pane first. Perfect? no.
Follow-up: find why `npx playwright test` hangs on this machine; not checked against real Trello.
