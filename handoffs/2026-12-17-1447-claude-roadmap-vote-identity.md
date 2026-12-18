# Roadmap vote identity is client-sent (spoofable)

## Asked
Found by a review agent on 2026-12-17 (no user request). Votes on the public roadmap can be spoofed.

## Evidence
- `workers/trello-sheet-sync/src/roadmap.js:116-117`: the voter is read from the `x-voter` request header, and only its format is checked (`validVoter`, 400 on bad format). Nothing ties it to a real identity.
- `workers/trello-sheet-sync/src/roadmap.js:110`: the doc comment says "No sync secret: the page is public."
- `components/roadmap/roadmap-ui.js:52-63`: the browser makes its own voter id (localStorage UUID) and sends it in `x-voter`. Clearing storage or sending any header gives a new vote identity.
- Vote route toggles "adds or removes the caller's vote" (roadmap.js:110-112), so one client can cast many votes by rotating the header.

## Plan
- [ ] Issue a server-signed anonymous voter cookie (HttpOnly, SameSite=Lax) from the Worker; derive voter id from it, not from the header
- [ ] For a signed-in user, use the account id as the voter id
- [ ] Enforce one vote per identity per idea (server-side check, not client-side)
- [ ] Rate-limit POST /roadmap/api/ideas and /vote per IP and per identity
- [ ] Keep `x-voter` out of the trust path; remove it from roadmap-ui.js
- [ ] Tests: a forged x-voter header does not change the count; a second vote from the same identity is rejected

## Done when
- A request with a made-up `x-voter` header cannot vote as another person.
- Repeat votes from one identity are rejected, with a test that asserts the stored count.
- `npm run check` and the roadmap tests pass.

## Files likely touched
workers/trello-sheet-sync/src/roadmap.js, components/roadmap/roadmap-ui.js, the roadmap tests.
