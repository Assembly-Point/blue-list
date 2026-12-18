# Asked
OpenAI API key "doesn't work", connect UI hard to understand.
## Plan
- [x] Trace connect flow - [x] Fix - [x] Verify - [x] Ship
## Decisions
- Cause of the confusion: test failures went to a hidden settings panel and the key was saved anyway.
- Now tested before saving; reason shown under the field (`AgentConnect.explain`), 60 s timeout.
- api.openai.com does allow browser calls (CORS checked with curl): removed the text claiming otherwise.
## Files touched
components/agent/{agent-connect.js,agent-connect.css,agent-ui-lane.js,agent-provider-provider-settings-http.js}, test/agent-connect-explain.test.js
## Changelog line
Connexion à l’IA : erreurs expliquées sous le champ.
## Retro
Verified how: unit tests, npm run check, card rendered with a simulated quota error. No real OpenAI key tried.
Perfect? no. Follow-up: user retries their key.
