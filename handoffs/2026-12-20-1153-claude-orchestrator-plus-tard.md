# Orchestrateur: « Plus tard » column with vague horizons

- **Agent:** claude (Opus 5.5)
- **Asked at:** 2026-12-20 11:52 (local)
- **Finished at:** 2026-12-20

## Asked
On the right side of the Orchestrateur, show « Plus tard » with degrees of urgency (Bientôt, Éventuellement, Dans un futur lointain, etc.). Reading taken: a column at the right of the day columns, mirroring « À planifier » on the left, with one drop zone per vague horizon (the existing `DUE_DATE_VAGUE_OPTIONS`), so a card can be pushed to a horizon by drag and drop and cards already on a horizon are visible without zooming out to the Vague scale.

## Plan
- [x] `DashboardModel.laterTiers` (model, tested)
- [x] right column in my row; matching cell in each person's row so columns stay aligned
- [x] hidden at the Vague scale (the horizons are already the columns there)
- [x] changelog line
- [x] checks pass; committed; on `main`

## Decisions
- Always shown tiers: Bientôt, Dans quelques mois, Dans un futur lointain, Éventuellement (catalogue order, nearest first). Any other horizon appears only when a card sits on it, so the column stays short.
- Tier ids come from the existing catalogue; no new stored value.

## Files touched
- `components/dashboard/dashboard-model.js`, `test/orch-later.test.js`
- `components/dashboard/dashboard-ui-today.js`, `components/dashboard/dashboard-ui-zoom.js`, `components/dashboard/dashboard-ui.css`
- `components/dashboard/people-board-ui.js`, `components/dashboard/people-board-ui.css`

## Changelog line
- Orchestrateur : une colonne « Plus tard » à droite range les cartes par horizon (Bientôt, Dans quelques mois, Dans un futur lointain, Éventuellement) ; glisser une carte dessus la place à cet horizon.

## Retro
- **Duration:** about 25 min.
- **Verified how:** unit tests (orch-later), `npm run check`, full unit suite, browser screenshots at 1400 and 390 px, a real drag onto a horizon.
- **Wasted time on:** other, set `tp-onboarded` in localStorage or the page redirects to Onboarding.
- **Faster next time:** none.
- **Perfect?** no: not checked with completed/blocked cards on a horizon or long text; other views (Gantt, Kanban) were not touched, the column is Orchestrateur only.
- **Follow-up:** none.
