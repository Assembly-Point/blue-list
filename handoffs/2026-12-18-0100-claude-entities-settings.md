# Entities, settings, automations, secondary pages

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-18 00:55 (local)
- **Finished at:**

## Asked
Fix scout 8 findings: entity creation no longer says archived, entity delete is undoable, assistant language naming, draft automations, plus OPEN items (changelog page, worker health, duplicate eraseAll).

## Plan
- [ ] 1 auto-history describe: entity cards never "archivée"; tests
- [ ] 2 entity delete undoable through shared history
- [ ] 5 "Langue de l'assistant"
- [ ] 6 draft automations
- [ ] OPEN: changelog page, worker health, eraseAll
- [ ] changelog lines; checks pass; on `main`

## Decisions
- Entity cards are internal closed Trello cards: their raw writes are described as create/edit, the closed flip is skipped, and they are not undoable from the raw entry.

## Files touched
(see commits)

## Changelog line
(see CHANGELOG.md)

## Retro
- **Duration:**
- **Verified how:**
- **Wasted time on:**
- **Faster next time:**
- **Perfect?**
- **Follow-up:**
