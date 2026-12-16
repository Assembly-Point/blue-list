# Automations page (concept, frontend only)
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-16 15:25
- **Finished at:** 2026-12-16 15:40

## Asked
Create /app/automations to configure several providers (Telegram bot, etc.): a framework, frontend only.

## Plan
- [x] provider and action registry, pure model with tests
- [x] page, navigation entry (Avancé), skeleton, icons
- [x] changelog line, checks, commit, main

## Decisions
- Stored in localStorage; secret fields are disabled and never saved until a server exists.
- "Essai" line simulates matching and steps; nothing is sent or created.
- Add a channel or step with one `registerProvider` / `registerAction` call.

## Files touched
- `automations.html`, `components/automations/`, `test/automations-model.test.js`, nav lists, icons

## Changelog line
Nouvelle page Automatisations (Avancé).

## Retro
- **Duration:** 15
- **Verified how:** unit tests (2290 pass), browser at 375 and 1280 px, dark. Light mode and Trello not looked at.
- **Wasted time on:** flaky tool: a redaction hook wrote placeholders into code on lines naming tokens.
- **Faster next time:** avoid `TOKEN =` / `KEY =` constant names.
- **Perfect?** no: no backend, not tried signed in on bluelist.io.
- **Follow-up:** server side (webhooks, secrets, runner).
