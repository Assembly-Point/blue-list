# End other sessions on account deletion
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-17 10:40

## Asked
Close the gap left by Settings > Sécurité: other devices stayed signed in after account deletion.

## Plan
- [x] erase marks in the store, refuse older sessions (ended.js), drop old offline journal
- [x] changelog line
- [x] checks pass; committed; on `main`

## Decisions
- Marks are cached 60 s per isolate to avoid one store read per call, so another device can last up to a minute.
- Also removed a duplicated `eraseAll` left in store.js by the previous task.

## Files touched
- workers/trello-sheet-sync/src/work/{ended,index,app,auth,store}.js, components/work/work-saves.js, tests

## Changelog line
Supprimer votre compte déconnecte aussi vos autres appareils.

## Retro
- **Verified how:** check, unit tests (router + store). Not tried with two real devices.
- **Perfect?** no: a device with a slow clock could drop edits made just after an erase.
- **Follow-up:** none.
