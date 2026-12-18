# Entities, settings, automations, secondary pages

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-18 00:55 (local)
- **Finished at:** 2026-12-18 01:35

## Asked
Fix scout 8 findings: entity creation no longer says archived, entity delete is undoable, assistant language naming, draft automations, plus OPEN items (changelog page, worker health, duplicate eraseAll).

## Plan
- [x] 1 auto-history describe: entity cards never "archivée"; tests
- [x] 2 entity delete undoable through shared history
- [x] 5 "Langue de l'assistant"
- [x] 6 draft automations
- [x] OPEN: changelog page, worker health, eraseAll
- [x] changelog lines; checks pass; on `main`

## Decisions
- eraseAll was already defined once in store.js: nothing to remove; OPEN line dropped.
- Changelog: no per-entry version (build-info releases carry none).
- Entity cards are internal closed Trello cards: their raw writes are described as create/edit, the closed flip is skipped, and they are not undoable from the raw entry.

## Files touched
`components/shared/auto-history.js`, `history-panel.js`, `entities-ui-section.js`, `automations-*`, `settings.html`, `view-tabs.js`, `settings-index.js`, `workers/trello-sheet-sync/src/health.js`, `src/index.js`, `components/about/about-changelog.js`, tests

## Changelog line
(see CHANGELOG.md)

## Retro
- **Duration:** 40 min
- **Verified how:** unit tests (auto-history, automations-model, worker-health, about-page); browser: entity create toast, delete then Annuler and Ctrl+Z, reload, draft switch, changelog filter at 390 dark.
- **Wasted time on:**
- **Faster next time:**
- **Perfect?** yes, except the changelog has no per-entry version.
- **Follow-up:**
