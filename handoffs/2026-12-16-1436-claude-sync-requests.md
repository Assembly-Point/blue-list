# trello-sheet-sync requests
## Asked
trello-sheet-sync uses far too many resources (72.8k requests).
## Plan
- [x] Measure with wrangler tail
- [x] Serve saves/sdk/account.js of /app as static files
## Decisions
The main fix was 388d28d (another session): /app components and build-info.json no longer run a Worker, confirmed live.
This adds the three injected scripts (17 of 57 requests in a 90 s capture), revalidated through _headers.
## Files touched
workers/trello-sheet-sync/src/work/index.js, scripts/build-site.js, test/work-worker.test.js
## Changelog line
None (covered by today's line).
## Retro
- Verified how: npm run check, npm run test:unit (2287 pass, 0 fail), site build; tail after deploy.
- Wasted time on: redid 388d28d before reading the new commits.
- Faster next time: git fetch and git log before editing.
- Perfect? yes.
