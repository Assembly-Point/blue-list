# Lessons

Mistakes earlier agents already paid for, grouped by topic, newest first. Read the topic you are about to touch.
Add one line only for something new: `YYYY-MM-DD <agent>: what went wrong, what to do instead.`
A lesson seen three times moves into the "This project" section of AGENTS.md (or into a script that prevents it) and leaves this file.

## General
2026-12-16 claude: the Worker serves `file?v=x` as immutable for a year; bump every `?v=` in the pages when you edit that file, or returning browsers keep the old one.
2026-12-16 claude: `wrangler dev` replaces the request host (URL, Host and mf-original-hostname) with the route's host, so a "localhost only" check never passes; run it with `--local-upstream localhost:8787`.
2026-12-16 claude: `workers/trello-sheet-sync/src/work/store.js` imports `cloudflare:workers` and cannot be loaded by node tests: keep logic in plain modules (native.js, google.js) and test those with an in-memory store.
