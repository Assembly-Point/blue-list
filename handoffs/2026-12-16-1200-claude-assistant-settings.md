# Assistant settings in Settings, connect card

## Asked
Assistant config panel belongs in Settings > Assistant; the full page is the chat only. "Configurer le fournisseur" becomes a sign-in UI (OpenRouter or other).

## Plan
- [x] AgentUI `settingsOnly` (Settings) and `settingsHref` (gear navigates)
- [x] `agent-connect.js`: OpenRouter OAuth PKCE (`oauth-openrouter.html`), OpenAI key paste, advanced fields folded

## Decisions
- Only OpenRouter offers third-party sign-in; OpenAI needs a pasted key.
- Card-back and task-page assistants keep their inline settings.

## Files touched
components/agent/*, components/profile/profile-settings.js, settings.html, pages loading the agent UI.

## Changelog line
Yes (2026-12-16).

## Retro
- Verified how: check, unit, smoke; screenshots; mocked OpenRouter sign-in end to end.
- Perfect? no: real OpenRouter sign-in not tried (needs an account), especially inside the Trello iframe.
- Follow-up: in OPEN.md.
