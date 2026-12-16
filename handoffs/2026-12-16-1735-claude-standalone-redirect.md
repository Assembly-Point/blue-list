# Views opened outside Trello

## Asked
Fix the error report "Trello iframe handshake timed out" on bluelist.io/dashboard; explain the link with Trello.

## Plan
- [x] Redirect top-level bluelist.io views to /app/
- [x] Test, changelog, push

## Decisions
The root pages are the Trello Power-Up; opened without Trello they redirect to the same view under /app/ (Google sign-in).

## Files touched
components/priority/priority-trello-sort-actions.js, test/standalone-redirect.test.js, CHANGELOG.md

## Changelog line
Ouvrir une vue sur bluelist.io hors de Trello mène maintenant à l'application (/app) au lieu d'afficher une erreur.

## Retro
- Duration: about 15 min
- Verified how: npm run check, npm run test:unit (2247 pass, 3 skipped), curl of /app/dashboard signed out (sign-in page)
- Wasted time on: nothing notable
- Faster next time: check `window.parent` first for handshake errors
- Perfect? yes
- Follow-up: none
