# Planner stops inventing subtasks

- **Agent:** claude (cloud session)
- **Asked at:** 2026-12-20 16:53 (UTC)
- **Finished at:** 2026-12-20 17:10 (UTC)

## Asked
Adding "Call kate" with the AI produced subtasks like "Find Kate's number". Make AI-added tasks short and never assume facts.

## Plan
- [x] find the cause: components/planner prompt demanded 2 to 8 subtasks for every card
- [x] prompt: invent nothing, subtasks and description empty by default
- [x] code guards: min 3 subtasks, none for a short title (4 words or fewer) with no description
- [x] tests, changelog, commit

## Decisions
- Prompt plus deterministic guard, because a prompt alone cannot be trusted to stay quiet.

## Files touched
- `components/planner/planner-model.js`, `test/planner.test.js`

## Changelog line
Planificateur IA : une tâche simple comme « Appeler Kate » ne reçoit plus de sous-tâches inventées, et la description reste courte.

## Retro
- **Duration:** about 17 minutes.
- **Verified how:** tests (planner.test.js, npm run test:unit, npm run check); no browser, the change is prompt and pure logic.
- **Wasted time on:** nothing.
- **Faster next time:** n/a.
- **Perfect?** No: the model's real replies were not run live; check by adding "Call Kate" in the app after deploy.
- **Follow-up:** none.
