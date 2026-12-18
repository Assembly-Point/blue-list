# AI provider fallback
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-16 12:28
- **Finished at:** 2026-12-16 12:45

## Asked
Assistant failed with OpenRouter's "maximum cost exceeds your available credits". Fix it and allow another AI provider.

## Plan
- [x] retry with fewer tokens, then `openrouter/free`; cap OpenRouter requests at 4000 output tokens
- [x] Gemini preset and connect button, "Changer de fournisseur" on errors
- [x] changelog line, tests, on `main`

## Decisions
- Gemini as second provider: free tier, browser CORS OK, `gemini-flash-latest` alias.
- "gemini" contains "mini": model class now matches "mini" only as a whole segment.

## Files touched
- `components/agent/` (base, parse-suggestion, connect, ui-btn, ui-agent, ui-suggestion), `test/agent-credit-fallback.test.js`, READMEs

## Changelog line
Assistant : sans crédits OpenRouter, un modèle gratuit prend le relais, et une clé Gemini (gratuite) peut remplacer OpenRouter.

## Retro
- **Duration:** 17 min
- **Verified how:** check, unit tests, fake-Trello screenshots with a mocked 402.
- **Wasted time on:** flaky tool (screenshot script selectors).
- **Faster next time:** drive settings.html directly.
- **Perfect?** no: no real OpenRouter or Gemini call.
- **Follow-up:** try both with a real key on bluelist.io.
