# Plump blueberry blob avatar

- **Agent:** claude (Fable 5.2)
- **Asked at:** 2026-12-18 05:25 (container time)
- **Finished at:** 2026-12-18 06:10

## Asked
Replace the assistant's avatar with a plump blob like the reference photo: eyes only, blueberry colours, a hat now and then.
Reading taken: "avatars" means the assistant's face (chat, dock, onboarding, settings, brand page), not people's Trello photos.

## Plan
- [x] one shared drawing (body, shade, beret) in `user-profile.js`, used by the chat face, the dock, onboarding
- [x] face keeps eyes only (brows, cheeks, mouths removed), beret on about one face in five
- [x] palette becomes seven blueberry shades; old colour names map to the nearest shade; hex still accepted
- [x] assistant prompts list the new colour names
- [x] brand avatar page shows the new blob (`assets/avatar.svg`)
- [x] changelog line
- [x] checks pass; committed; on `main`

## Decisions
- Old stored keys (orange, yellow, green, teal, pink, coral, red) become berry shades, so nobody keeps a peach face. French names for non-berry colours (jaune, rouge...) resolve to a hex, so "change ta couleur pour jaune" still works.
- Face styles (Classique, Doux...) stay: they now only change the eyes.
- Mouth, brow and cheek CSS left in place (dead selectors, harmless); removing 300 lines of it is a separate cleanup (OPEN.md).
- The PNG download on /brand/avatar/ is removed: only the SVG exists for the new avatar.

## Files touched
- `components/profile/user-profile.js`, `components/agent/agent-ui-face.js`, `agent-ui-play.js`, `agent-base.js`, `agent-ui-agent.js`, `agent-ui-lane.js`, `agent-context-system.js`, `agent-chat-store.js`, `agent-actions-assistant.js`, `agent-parse-action-suggestion-normalizers-post.js`, `agent-provider-provider-settings-http.js`, `agent-ui.css`
- `components/shared/assistant-dock.js`, `assistant-dock.css`, `components/onboarding/avatar-step.js`, `onboarding.css`
- `assets/avatar.svg`, `brand/avatar/index.html`, `test/agent-color.test.js`, `sandbox/verify-agent-identity.js`, `CHANGELOG.md`

## Changelog line
- Assistant : nouvel avatar, un bleuet dodu avec seulement des yeux, dans des teintes de bleuet (givre, bleuet, indigo, nuit, violet, prune, mauve), qui porte parfois un béret.

## Retro
- **Duration:** about 45 minutes.
- **Verified how:** unit tests (agent-color and the full unit run), `npm run check`, one render sheet of the blob at chat, dock and onboarding sizes in every shade, light and dark, and the /brand/avatar/ page on the dev server. The live chat face inside the app was not rendered (pages need Trello).
- **Wasted time on:** wide search: colour keys are repeated in prompts, CSS and three JS files.
- **Faster next time:** one source for the colour keys (CSS vars set inline from the palette instead of `data-aura` blocks).
- **Perfect?** no: dead mouth/brow CSS remains; the dock always shows the "bleuet" shade, not the member's colour.
- **Follow-up:** see OPEN.md.
