# Open source audit: secrets and private data

- **Agent:** claude (Opus 5.5)
- **Asked at:** 2026-12-21 09:25
- **Finished at:** 2026-12-21 09:40

## Asked
Make sure the repo holds no secrets and is ready to be open sourced.

## Plan
- [x] inventory (1398 files, remote Assembly-Point/blue-list is already PUBLIC, 0 forks, secret scanning + push protection on)
- [x] scan tree and full history for keys, tokens, private keys, .env/.dev.vars, credentials: none found
- [x] scan for personal data: user paths, emails, phones, IPs, internal hosts, Google doc ids
- [x] replace a real phone number, a real Google Doc id and a user path with neutral values
- [x] ignore `.env*`, `.dev.vars`, `*.pem`, `*.log` at the root
- [x] changelog line: none, not user-visible
- [x] `npm run check`, `test/people.test.js`, `sandbox/verify-markdown.js`; committed; on `main`

## Decisions
- No history rewrite: the repo is already public and no secret was ever committed, so there is nothing to purge or rotate.
- Trello app key `e449f4...` stays: a Trello Power-Up API key is public by design (the token is the secret, and it is never in code).
- Agent files (`AGENTS.md`, `CLAUDE.md`, `.claude/`, `.cursor/`, `handoffs/`, `.overnight/`) stay tracked: they hold no secrets and the multi-agent workflow (cloud sessions, worktrees) reads them from git.
- `LIFE_BOARD_ID` (`oESYPwNf`, the owner's home Trello board) stays: a board short link grants nothing without a Trello login. Owner may move it to a secret.

## Files touched
- `.gitignore`, `components/profile/profile-people.js`, `test/people.test.js`, `sandbox/verify-markdown.js`, `docs/app.md`

## Changelog line
none: not user-visible

## Retro
- **Duration:** 15 min
- **Verified how:** regex scans of tree and `git log --all -p`; check + affected tests.
- **Wasted time on:** nothing
- **Faster next time:** install gitleaks for one-command history scans.
- **Perfect?** yes for secrets; the owner's Windows user name still appears in `AGENTS.md` commands (shared template).
