# Conversation vocale avec l'assistant

- **Agent:** claude (Opus 5.5)
- **Asked at:** 2026-12-20 11:48 (local)
- **Finished at:** 2026-12-20 12:10

## Asked
Bring the hands-free voice conversation of vvd-photo-metadata (Orville: `orville-converse.js`, `orville-voice.js`) into Blue List so the assistant can be talked to in natural language.

## Plan
- [x] Read Orville's conversation loop (mic always open, echo of its own voice ignored, talking over it lowers then stops it, "au revoir" ends)
- [x] Pure helpers in `components/shared/voice-talk-model.js` + tests
- [x] `components/shared/voice-talk.js`: mic button, recognition loop, spoken answers
- [x] Wire into the dock (every view) and the Assistant page chat
- [x] Add the scripts to every page that loads `assistant-composer.js`
- [x] changelog line, docs (en/fr)
- [x] checks pass; committed; on `main`

## Decisions
- Voice is the browser's own (speechSynthesis, fr-CA voice when there is one), not Orville's Supertonic model: no 100+ MB download inside a Trello frame. Porting Supertonic is a follow-up.
- Off by default (Orville opens the mic by itself on its home page). The dock is on every view inside Trello; an open mic nobody asked for would surprise.
- No button at all when the browser has no speech recognition (Firefox), per "never ship a control that does not work".

## Files touched
- new: `components/shared/voice-talk-model.js`, `voice-talk.js`, `test/voice-talk-model.test.js`
- `components/shared/assistant-dock.{js,css}`, `components/agent/assistant-chat-composer.js`, `agent-ui-listen.js`, `agent-ui-turn.js`
- 15 pages (script tags), `docs/guide/{en,fr}/assistant.md`, `CHANGELOG.md`

## Changelog line
Assistant : un bouton micro lance une conversation mains libres...

## Retro
- **Duration:** about 25 min
- **Verified how:** unit tests (model, 7) + full unit suite + `npm run check`; Playwright on the fake Trello with mocked SpeechRecognition/speechSynthesis (desk, phone, dark): listen, send, answer read, goodbye. Not tried with a real microphone or the Assistant page.
- **Wasted time on:** other, fake Trello redirects to onboarding unless `tp-onboarded` is set.
- **Faster next time:**
- **Perfect?** no, real-mic test and Assistant page look not done; voice is the browser's, not Orville's Supertonic.
- **Follow-up:** try on bluelist.io with a real mic; optionally port Supertonic (orville-voice*.js).
