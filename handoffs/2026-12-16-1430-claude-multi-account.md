# Multi-account sign-in on /app

## Asked
Sign in with several Google accounts and switch from the top right, like Google.

## Plan
- [x] Server: keep one session per account, add / switch / sign out
- [x] Client: account menu top right
- [x] Guard tabs left on the previous account
- [x] Tests and browser check (desktop, phone)

## Decisions
- /app only (work and life are allowlisted, one board). Max 5 accounts (cookie size).
- "Se deconnecter" signs out the current account only; a second item signs out all.

## Files touched
workers/trello-sheet-sync/src/work/{accounts,app,index}.js, components/work/work-{account,sdk}.js, scripts/icons.custom.json, vvd-icons.generated.*, test/app-accounts.test.js, docs/app.md

## Changelog line
Plusieurs comptes Google dans Blue List.

## Retro
- Duration: about 30 min
- Verified how: npm run check, test:unit, wrangler dev in the browser pane with signed test cookies
- Wasted time on: preview port moved, breaking same-origin until re-pinned
- Faster next time: pick a free port first
- Perfect? no
- Follow-up: real Google "add account" round trip untried
