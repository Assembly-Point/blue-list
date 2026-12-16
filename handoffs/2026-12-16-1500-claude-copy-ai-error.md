# Copy a failed AI answer
- **Agent:** claude (Sonnet 5.5)

## Asked
When the AI answer is bad, let the user copy the error message.

## Plan
- [x] "Copier les détails" on error lines of the assistant dock
- [x] the unreadable AI reply goes into the copied report
- [x] changelog line
- [x] checks pass; committed; on `main`

## Decisions
- Reused TpErrors.copyButton (error panel). The /assistant page already had the button on its errors.

## Files touched
- components/shared/assistant-dock.js, assistant-dock.css, error-panel.js, components/kanban/kanban-ai.js

## Changelog line
Assistant : un message d'erreur a un bouton « Copier les détails ».

## Retro
- **Verified how:** one render in Edge with stubbed AI, clipboard content read back; npm run check, test:unit.
- **Wasted time on:** nothing.
- **Perfect?** no: on /assistant, file-upload errors copy the message without the raw AI reply.
- **Follow-up:** none
