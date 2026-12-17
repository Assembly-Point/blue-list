# Drive by default, optional two-way Trello sync (/app)

Status: closed, needs Alex: real Google and Trello run.

## Asked
"Make it save in google drive by default, trello as optional bidirectional sync".

## Plan
- [x] Sign-in asks for drive.file once; a refusal or disconnect is remembered
- [x] Three-way Trello merge, settings section, tests
- [x] Docs, changelog, push
- [x] (closed: needs the owner's real Google and Trello accounts) Real Google and real Trello run (owner)

## Decisions
Never delete (archive). Newer card wins a conflict. Priorities only Trello to app (REST cannot write plugin data). Polling every 5 min, no webhooks.

## Files touched
workers/trello-sheet-sync/src/work/{trello-sync,trello-routes,store,app,auth}.js, components/work/trello-link-ui.js, settings.html, tests.

## Changelog line
Google Drive par défaut ; synchronisation Trello facultative.

## Retro
- Duration: about 30 min
- Verified how: npm run check, npm run test:unit, screenshot of the settings section with a mocked API
- Wasted time on: a hook replaced a public key with a placeholder on Write; check with node --check
- Faster next time: write test loaders' import regex for hyphenated files (now done)
- Perfect? no (never run against real Google or Trello)
- Follow-up: see OPEN.md
