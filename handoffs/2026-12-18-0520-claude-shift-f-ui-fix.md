# Maj+F : demander une correction à Claude depuis l'écran

- **Agent:** claude (Haiku 5.5), Blue List project thread
- **Asked at:** 2026-12-18 05:20 (UTC, the thread's clock)
- **Finished at:** 2026-12-18 (see the thread)

## Asked
Alex wants Maj+F to open a prompt in the app, then a click or a highlight on a part of the UI, so that the request goes to Claude to fix things. Reading taken: the picker and prompt ship now, with copy-to-clipboard as the delivery path. Sending straight to Claude (a GitHub issue through the Worker) needs Alex's choice and a token, so it is not built.

## Plan
- [x] read AGENTS, MEMORY, OPEN, architecture; check the dock (read-only search, no code access) and the delivery options
- [x] shared picker and prompt: `components/shared/ui-fix-prompt.js` and `.css`
- [x] load them on every page that loads side-nav.js (19 pages)
- [x] unit tests for the pure part (`test/ui-fix-prompt.test.js`)
- [x] browser check at 390 px: pick, prompt, copy, Maj+F ignored inside a text field
- [x] changelog line (French)
- [x] `npm run check` passes
- [x] commit and push `claude/project-thread-pc2win`; no merge

## Decisions
- Delivery: copy only. The dock's `ask()` is read-only search on the board (it prefixes "sans rien modifier"), so it cannot change code.
- No Send button: a button that does nothing is not shipped.
- Element context: tag, CSS path, aria/title label, visible text, first 600 characters of HTML, page path, viewport. Typed values in inputs are never read.
- Pick by click; text selected before Maj+F is also included.
- Phones have no Maj+F: nothing shown there.

## Files touched
- `components/shared/ui-fix-prompt.js`, `components/shared/ui-fix-prompt.css` (new)
- `test/ui-fix-prompt.test.js` (new)
- 19 page HTML files that load `side-nav.js` (script and stylesheet lines)
- `CHANGELOG.md`, `.gitignore` (`tmp/`), `handoffs/OPEN.md`

## Changelog line
- Maj+F : sur chaque page, appuyez sur Maj+F, cliquez sur la partie à corriger, écrivez la demande, puis copiez-la pour Claude Code.

## Retro
- **Duration:** about 25 minutes.
- **Verified how:** unit tests (6 pass); Playwright on a local demo page at 390 px wide: pick, prompt, clipboard copy, Maj+F inside an input does nothing. Not run on the real app views (no Trello session here).
- **Wasted time on:** nothing.
- **Faster next time:** check the page's icon set (`vvd-icons.generated.css`) before choosing icon names.
- **Perfect?** no: not looked at on the real pages with their icons and themes; the hint pill wraps to two lines on a phone.
- **Follow-up:** Alex decides whether the report goes to a GitHub issue through the Worker (needs a GitHub token secret that he sets); see OPEN.md.
