# Security baseline: headers, share keys, rate limits, sync secret

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-19 21:00
- **Finished at:** 2026-12-19 21:35

## Asked
Bring the security checklist at assemblypoint.ca/security to 100% for this project (secrets, history, authz, deps, input, abuse, headers...). Take the most likely reading: fix what the code and the live site showed.

## Plan
- [x] Scan files and full history for secrets (counts only): fixtures and CSS words only
- [x] `npm audit`: root 0; workers/trello-sheet-sync had 6 (wrangler dev chain), fixed in its lockfile
- [x] Share edit keys came from `Math.random`: now crypto with rejection sampling
- [x] Rate limits on public writes (share create 20/min, share edit 60/min, roadmap 30/min per address)
- [x] No security headers on bluelist.io: added to `_headers` (build-site.js), the site Worker and the data Worker
- [x] `/webhook/undefined` was a valid address when SYNC_SECRET is unset; secrets now compared in constant time
- [x] Tests: `test/security-worker.test.js` (7 tests); full unit run 2542 pass
- [x] changelog line

## Decisions
- No X-Frame-Options on the landing page and the Power-Up pages: Trello embeds them. Only privacy, terms and about forbid framing.
- No CSP yet: pages carry inline scripts. Needs a nonce or hash pass first.
- Rate limit is in-isolate memory (a brake, not a guarantee); a Durable Object counter would be exact.

## Files touched
- `workers/trello-sheet-sync/src/security.js` (new), `index.js`, `share.js`, `roadmap.js`, `package-lock.json`
- `worker/index.js`, `scripts/build-site.js`, `test/security-worker.test.js`

## Changelog line
Sécurité : les liens de partage ont des clés impossibles à deviner, l'écriture publique est limitée en fréquence et le site envoie des en-têtes de sécurité.

## Retro
- **Duration:** 35 min.
- **Verified how:** tests (security-worker, full unit run); live headers re-probed after deploy is the open item.
- **Wasted time on:** nothing.
- **Faster next time:** a node test loader stub for `cloudflare:workers` now exists in the new test.
- **Perfect?** no: no CSP, no exact rate limit, live headers not yet re-probed, Google sign-in not exercised end to end.
