# Onboarding avatar step, blueberry default
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-17 11:18 (local)
- **Finished at:** 2026-12-17 11:28

## Asked
Short avatar customization step in onboarding; default avatar looks like a blueberry. Read "avatar" as the assistant's.

## Plan
- [x] Blueberry default (crown on the face, blue, "Blue")
- [x] Onboarding step "Avatar" (preview, colour, name)
- [x] changelog line
- [x] checks, commit, `main`

## Decisions
- Existing profiles keep their saved colour and name.
- Crown shown on every colour and face style; path lives in `UserProfile.BERRY_CROWN`.

## Files touched
- components/onboarding/{avatar-step.js,onboarding-ui.js,onboarding.css}, onboarding.html
- components/profile/user-profile.js, components/agent/{agent-ui-face.js,agent-ui-btn.js}, test/agent-color.test.js

## Changelog line
Accueil : nouvelle étape pour nommer et colorer votre assistant, qui a maintenant l’air d’un bleuet (Blue par défaut).

## Retro
- **Duration:** 10
- **Verified how:** tests (agent-color, profile cache, debug-log, first-run), renders in tmp/ (desktop, phone, assistant).
- **Wasted time on:** nothing
- **Faster next time:** nothing
- **Perfect?** yes
- **Follow-up:** none
