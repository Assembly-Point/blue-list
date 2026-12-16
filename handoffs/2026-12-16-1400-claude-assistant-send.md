# Assistant: async send, arrow-up edit, errors, wait panel

## Asked
Send at once and empty the box, arrow up to edit, show errors, rich loading like vvd-photo-metadata, comforts.

## Plan
- [x] agent-ui-turn.js/.css (recall, edit, draft, stop, retry)
- [x] Browser test (desktop, phone), checks

## Decisions
- Stop ignores the late answer; the request itself is not aborted.
- Editing a sent message replaces it and everything after; done actions stay done.

## Retro
Verified how: npm run check, test:unit, temporary Playwright flow with a mock model. Perfect? no: dark theme and a real provider not tried.
