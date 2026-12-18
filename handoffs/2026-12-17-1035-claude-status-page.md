# Richer status page
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-17 10:19
- **Finished at:** 2026-12-17 10:35

## Asked
Much more detail on À propos > État: server health, third-party services and their status.

## Plan
- [x] public GET /app/api/status (work/status.js), cached 60 s
- [x] about-status.js page: verdict, server, services, connection, version
- [x] changelog, openapi.json, tests

## Decisions
- Each service: our own reachability test, plus the provider's status page when it has one.
- Public route, no account data, no secrets.

## Files touched
- `workers/trello-sheet-sync/src/work/{status.js,index.js}`, `components/about/*`, `about.html`, `openapi.json`, `test/status.test.js`

## Changelog line
À propos > État : santé du serveur, temps de réponse et état de chaque service externe, avec bouton Actualiser.

## Retro
- **Duration:** about 25 minutes.
- **Verified how:** unit suite, structure check, screenshots with live probes (desktop, phone, dark).
- **Wasted time on:** other (heredoc failure, first-run onboarding redirect in screenshot script).
- **Faster next time:** set `tp-onboarded` before screenshots.
- **Perfect?** yes. First deploy showed the database as down (public route opened an account store); fixed and checked live.
- **Follow-up:** none
